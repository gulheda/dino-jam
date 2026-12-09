import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { auditLogs, events, payouts, workLogs } from "@/server/db/schema";
import { ValidationError } from "@/server/errors";
import { createSession } from "@/server/services/attendance";
import { loadActor } from "@/server/services/auth";
import { approveWork, correctMinutes, listPayouts, syncWorkLogs } from "@/server/services/payouts";
import { freshDb, makeUser } from "../helpers";

describe("AT-17 Süre düzeltmesi denetim kaydına yazılır", () => {
  let db: Db; let ev: string; let org: Actor; let logId: string;
  const after = new Date("2027-02-10T00:00:00Z");

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select().from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    org = await loadActor(db, (await makeUser(db, "s-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    await makeUser(db, "s-egt@balikesir.edu.tr", [{ role: "instructor", eventId: ev }]);
    await createSession(db, org, ev, { title: "Shader", startsAt: new Date("2027-02-01T09:00:00Z"), endsAt: new Date("2027-02-01T12:00:00Z"), instructorEmail: "s-egt@balikesir.edu.tr" });
    await syncWorkLogs(db, ev, after);
    logId = (await db.select().from(workLogs))[0]!.id;
  });

  const audits = () => db.select().from(auditLogs).where(and(eq(auditLogs.action, "payout.minutes_corrected"), eq(auditLogs.entityId, logId)));

  it("gerekçesiz düzeltme 422 ve hiçbir şey yazılmaz", async () => {
    await expect(correctMinutes(db, org, logId, { minutes: "150", reason: "" })).rejects.toBeInstanceOf(ValidationError);
    expect(await audits()).toHaveLength(0);
  });

  it("bekleyen kayıtta dakika güncellenir; kim, eski, yeni ve gerekçe denetimde", async () => {
    await correctMinutes(db, org, logId, { minutes: "150", reason: "Ders yarım saat erken bitti" });
    expect((await db.select().from(workLogs).where(eq(workLogs.id, logId)))[0]).toMatchObject({ minutes: 150, plannedMinutes: 180 });
    const [a] = await audits();
    expect(a).toMatchObject({ actorId: org.userId, eventId: ev, data: { from: 150 + 30, to: 150, reason: "Ders yarım saat erken bitti" } });
  });

  it("onaydan sonra düzeltme onaylı satırı değiştirmez; farkı yeni düzeltme kaydı olarak ekler ve denetime yazar", async () => {
    await approveWork(db, org, logId, after);
    await correctMinutes(db, org, logId, { minutes: "165", reason: "Soru-cevap süresi eklendi" });
    const rows = await db.select().from(payouts).where(eq(payouts.workLogId, logId));
    const regular = rows.find((r) => r.kind === "regular")!;
    const corr = rows.find((r) => r.kind === "correction")!;
    expect(regular).toMatchObject({ minutes: 150, amountKurus: 187500 });
    expect(corr).toMatchObject({ minutes: 15, hourlyKurus: 75000, amountKurus: 18750, reason: "Soru-cevap süresi eklendi" });
    expect((await db.select().from(workLogs).where(eq(workLogs.id, logId)))[0]!.minutes).toBe(165);
    const all = await audits();
    expect(all).toHaveLength(2);
    expect(all.map((x) => x.data)).toContainEqual({ from: 150, to: 165, reason: "Soru-cevap süresi eklendi", correctionId: corr.id });
    const list = await listPayouts(db, org, ev, after);
    expect(list.totals[0]).toMatchObject({ approvedKurus: 187500 + 18750 });
  });

  it("süre azaltma düzeltmesi eksi tutarlı kayıt üretir", async () => {
    await correctMinutes(db, org, logId, { minutes: "160", reason: "Mola düşüldü" });
    const corr = (await db.select().from(payouts).where(and(eq(payouts.workLogId, logId), eq(payouts.kind, "correction")))).find((r) => r.reason === "Mola düşüldü")!;
    expect(corr).toMatchObject({ minutes: -5, amountKurus: -6250 });
  });
});
