import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { events, payouts } from "@/server/db/schema";
import { ForbiddenError } from "@/server/errors";
import { createSession } from "@/server/services/attendance";
import { loadActor } from "@/server/services/auth";
import { approveWork, getPayout, listPayouts, myPayouts, payoutsCsv, syncWorkLogs } from "@/server/services/payouts";
import { freshDb, makeUser } from "../helpers";

describe("AT-18 Eğitmen başka kişinin ücretini okuyamaz", () => {
  let db: Db; let ev: string; let org: Actor; let ece: Actor; let can: Actor; let other: Actor;
  const after = new Date("2027-02-10T00:00:00Z");

  beforeAll(async () => {
    db = await freshDb();
    const evs = await db.select().from(events);
    ev = evs.find((e) => e.slug === "dino-jam-2027")!.id;
    const ev26 = evs.find((e) => e.slug === "dino-jam-2026")!.id;
    org = await loadActor(db, (await makeUser(db, "p-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    ece = await loadActor(db, (await makeUser(db, "ece@balikesir.edu.tr", [{ role: "instructor", eventId: ev }])).id);
    can = await loadActor(db, (await makeUser(db, "can@balikesir.edu.tr", [{ role: "assistant_instructor", eventId: ev }])).id);
    other = await loadActor(db, (await makeUser(db, "p-org26@balikesir.edu.tr", [{ role: "organizer", eventId: ev26 }])).id);
    await createSession(db, org, ev, { title: "Ece dersi", startsAt: new Date("2027-02-01T09:00:00Z"), endsAt: new Date("2027-02-01T10:00:00Z"), instructorEmail: "ece@balikesir.edu.tr" });
    await createSession(db, org, ev, { title: "Can dersi", startsAt: new Date("2027-02-02T09:00:00Z"), endsAt: new Date("2027-02-02T10:00:00Z"), instructorEmail: "can@balikesir.edu.tr" });
    await syncWorkLogs(db, ev, after);
    for (const l of (await listPayouts(db, org, ev, after)).lines) await approveWork(db, org, l.workLogId, after);
  });

  it("eğitmen kendi hakedişini görür, yalnızca kendini", async () => {
    const mine = await myPayouts(db, ece, ev, after);
    expect(mine.lines).toHaveLength(1);
    expect(mine.lines[0]).toMatchObject({ sessionTitle: "Ece dersi", amountKurus: 75000 });
    expect(JSON.stringify(mine)).not.toContain("Can dersi");
    const asst = await myPayouts(db, can, ev, after);
    expect(asst.lines[0]).toMatchObject({ sessionTitle: "Can dersi", amountKurus: 40000 }); // yardımcı eğitmen varsayılanı 400 TL
  });

  it("başkasının hakediş satırı 403; kendi satırı okunur", async () => {
    const all = await db.select().from(payouts);
    const canRow = all.find((p) => p.userId === can.userId)!;
    const eceRow = all.find((p) => p.userId === ece.userId)!;
    await expect(getPayout(db, ece, canRow.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getPayout(db, ece, eceRow.id)).resolves.toMatchObject({ amountKurus: 75000 });
    await expect(getPayout(db, org, canRow.id)).resolves.toMatchObject({ amountKurus: 40000 });
    await expect(getPayout(db, other, canRow.id)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("eğitmen ve başka etkinliğin organizatörü listeyi ve CSV'yi alamaz", async () => {
    await expect(listPayouts(db, ece, ev, after)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(payoutsCsv(db, ece, ev)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listPayouts(db, other, ev, after)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(myPayouts(db, other, ev, after)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
