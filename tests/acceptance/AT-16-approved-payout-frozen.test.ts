import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { events, payouts } from "@/server/db/schema";
import { createSession } from "@/server/services/attendance";
import { loadActor } from "@/server/services/auth";
import { updateEventSettings } from "@/server/services/event-settings";
import { approveWork, listPayouts, setRate, syncWorkLogs } from "@/server/services/payouts";
import { freshDb, makeUser } from "../helpers";

describe("AT-16 Tarife değişince onaylanmış hakediş değişmez", () => {
  let db: Db; let ev: string; let org: Actor; let teacherId: string;
  const t0 = new Date("2027-02-01T09:00:00Z");
  const after = new Date("2027-02-10T00:00:00Z");

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select().from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    org = await loadActor(db, (await makeUser(db, "h-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    teacherId = (await makeUser(db, "h-egt@balikesir.edu.tr", [{ role: "instructor", eventId: ev }])).id;
    for (const d of [1, 2]) {
      await createSession(db, org, ev, { title: `Ders ${d}`, startsAt: new Date(t0.getTime() + (d - 1) * 86400_000), endsAt: new Date(t0.getTime() + (d - 1) * 86400_000 + 2 * 3600_000), instructorEmail: "h-egt@balikesir.edu.tr" });
    }
    await syncWorkLogs(db, ev, after);
  });

  it("onaylı hakediş eski tarifeyle kalır; bekleyen yeni tarifeyle hesaplanır", async () => {
    const before = await listPayouts(db, org, ev, after);
    const [first, second] = before.lines;
    expect(first).toMatchObject({ minutes: 120, hourlyKurus: 75000, amountKurus: 150000, status: "pending" }); // varsayılan 750 TL/saat
    await approveWork(db, org, first!.workLogId, after);

    await updateEventSettings(db, org, ev, "payouts", { instructorHourly: 1000, assistantHourly: 400 });
    await setRate(db, org, ev, { email: "h-egt@balikesir.edu.tr", hourly: "1200" });

    const now = await listPayouts(db, org, ev, after);
    const a = now.lines.find((l) => l.workLogId === first!.workLogId)!;
    const b = now.lines.find((l) => l.workLogId === second!.workLogId)!;
    expect(a).toMatchObject({ status: "approved", hourlyKurus: 75000, amountKurus: 150000 });
    expect(b).toMatchObject({ status: "pending", hourlyKurus: 120000, amountKurus: 240000 });
    const [row] = await db.select().from(payouts).where(eq(payouts.workLogId, first!.workLogId));
    expect(row).toMatchObject({ hourlyKurus: 75000, amountKurus: 150000, kind: "regular" });
    expect(now.totals.find((t) => t.userId === teacherId)).toMatchObject({ approvedKurus: 150000, pendingKurus: 240000 });
  });
});
