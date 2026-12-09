import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { auditLogs, events, payouts, workLogs } from "@/server/db/schema";
import { ConflictError, ForbiddenError, ValidationError } from "@/server/errors";
import { createSession } from "@/server/services/attendance";
import { loadActor } from "@/server/services/auth";
import {
  amountOf, approveWork, listPayouts, listRates, markPaid, payoutsCsv, recordWork, removeRate, setRate, syncWorkLogs,
} from "@/server/services/payouts";
import { freshDb, makeUser } from "../helpers";

describe("hakediş (FR-07)", () => {
  let db: Db; let ev: string; let org: Actor; let s1: string; let s2: string; let future: string;
  const after = new Date("2027-02-10T00:00:00Z");

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select().from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    org = await loadActor(db, (await makeUser(db, "u-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    await makeUser(db, "u-egt@balikesir.edu.tr", [{ role: "instructor", eventId: ev }]);
    await makeUser(db, "u-yrd@balikesir.edu.tr", [{ role: "assistant_instructor", eventId: ev }]);
    await makeUser(db, "u-ogr@ogr.balikesir.edu.tr", [{ role: "participant", eventId: ev }]);
    s1 = (await createSession(db, org, ev, { title: "Oturum S1", startsAt: new Date("2027-02-01T09:00:00Z"), endsAt: new Date("2027-02-01T11:30:00Z"), instructorEmail: "u-egt@balikesir.edu.tr" })).id;
    s2 = (await createSession(db, org, ev, { title: "Oturum S2", startsAt: new Date("2027-02-02T09:00:00Z"), endsAt: new Date("2027-02-02T10:00:00Z"), instructorEmail: "u-egt@balikesir.edu.tr" })).id;
    future = (await createSession(db, org, ev, { title: "Gelecek", startsAt: new Date("2027-03-01T09:00:00Z"), endsAt: new Date("2027-03-01T10:00:00Z"), instructorEmail: "u-egt@balikesir.edu.tr" })).id;
  });

  it("tutar: dakika × saat ücreti / 60, kuruşa yuvarlanır", () => {
    expect(amountOf(150, 75000)).toBe(187500);
    expect(amountOf(7, 100)).toBe(12); // 11,67 → 12
  });

  it("senkron: yalnızca bitmiş oturumlara kayıt açar, tekrar çağrıda çoğaltmaz, düzeltilmiş dakikayı ezmez", async () => {
    await syncWorkLogs(db, ev, after);
    await syncWorkLogs(db, ev, after);
    const logs = await db.select().from(workLogs);
    expect(logs).toHaveLength(2);
    expect(logs.find((l) => l.sessionId === s1)).toMatchObject({ plannedMinutes: 150, minutes: 150, role: "instructor" });
    expect(logs.find((l) => l.sessionId === future)).toBeUndefined();
  });

  it("tarife önceliği: oturum+kişi > oturum > kişi > varsayılan; geçersiz kapsam 422", async () => {
    await expect(setRate(db, org, ev, { hourly: "500" })).rejects.toBeInstanceOf(ValidationError);
    await expect(setRate(db, org, ev, { email: "yok@x.test", hourly: "500" })).rejects.toBeInstanceOf(ValidationError);
    await expect(setRate(db, org, ev, { email: "u-egt@balikesir.edu.tr", hourly: "-1" })).rejects.toBeInstanceOf(ValidationError);
    const rate = async (sid: string) => (await listPayouts(db, org, ev, after)).lines.find((l) => l.sessionId === sid)!.hourlyKurus;
    expect(await rate(s1)).toBe(75000);
    await setRate(db, org, ev, { email: "u-egt@balikesir.edu.tr", hourly: "800" });
    expect(await rate(s1)).toBe(80000);
    await setRate(db, org, ev, { sessionId: s1, hourly: "900,50" });
    expect(await rate(s1)).toBe(90050);
    await setRate(db, org, ev, { sessionId: s1, email: "u-egt@balikesir.edu.tr", hourly: "1000" });
    expect(await rate(s1)).toBe(100000);
    expect(await rate(s2)).toBe(80000);
    await setRate(db, org, ev, { sessionId: s1, email: "u-egt@balikesir.edu.tr", hourly: "1100" }); // üzerine yazar
    const rates = await listRates(db, org, ev);
    expect(rates.filter((r) => r.sessionId === s1 && r.email === "u-egt@balikesir.edu.tr")).toHaveLength(1);
    await removeRate(db, org, rates.find((r) => r.sessionId === s1 && r.email)!.id);
    expect(await rate(s1)).toBe(90050);
  });

  it("ek eğitmen: yardımcı eğitmen kaydı; katılımcı ya da aynı kişi ikinci kez 422/409", async () => {
    await recordWork(db, org, s1, { email: "u-yrd@balikesir.edu.tr", minutes: "90" }, after);
    const line = (await listPayouts(db, org, ev, after)).lines.find((l) => l.sessionId === s1 && l.role === "assistant_instructor")!;
    expect(line).toMatchObject({ minutes: 90, hourlyKurus: 90050 }); // oturum tarifesi herkes için
    await expect(recordWork(db, org, s1, { email: "u-ogr@ogr.balikesir.edu.tr", minutes: "60" }, after)).rejects.toBeInstanceOf(ValidationError);
    await expect(recordWork(db, org, s1, { email: "u-yrd@balikesir.edu.tr", minutes: "60" }, after)).rejects.toBeInstanceOf(ConflictError);
    await expect(recordWork(db, org, future, { email: "u-yrd@balikesir.edu.tr", minutes: "60" }, after)).rejects.toBeInstanceOf(ConflictError);
  });

  it("onay: ikinci onay 409; ödendi işaretlenir; denetim kayıtları", async () => {
    const line = (await listPayouts(db, org, ev, after)).lines.find((l) => l.sessionId === s2)!;
    await approveWork(db, org, line.workLogId, after);
    await expect(approveWork(db, org, line.workLogId, after)).rejects.toBeInstanceOf(ConflictError);
    const [p] = await db.select().from(payouts).where(eq(payouts.workLogId, line.workLogId));
    await markPaid(db, org, p!.id, after);
    await expect(markPaid(db, org, p!.id, after)).rejects.toBeInstanceOf(ConflictError);
    expect((await db.select().from(payouts).where(eq(payouts.id, p!.id)))[0]).toMatchObject({ status: "paid" });
    for (const action of ["payout.approved", "payout.paid", "payout.rate_set", "payout.work_recorded"]) {
      expect((await db.select().from(auditLogs).where(and(eq(auditLogs.action, action), eq(auditLogs.eventId, ev)))).length).toBeGreaterThan(0);
    }
    const list = await listPayouts(db, org, ev, after);
    expect(list.summary).toMatchObject({ paidKurus: 80000 });
  });

  it("eğitmen tarife koyamaz, onaylayamaz", async () => {
    const teacher = await loadActor(db, (await makeUser(db, "u-egt2@balikesir.edu.tr", [{ role: "instructor", eventId: ev }])).id);
    await expect(setRate(db, teacher, ev, { email: "u-egt2@balikesir.edu.tr", hourly: "5000" })).rejects.toBeInstanceOf(ForbiddenError);
    const line = (await listPayouts(db, org, ev, after)).lines.find((l) => l.status === "pending")!;
    await expect(approveWork(db, teacher, line.workLogId, after)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("CSV: BOM, ; ayraç, TL tutar; dışa aktarma denetime yazılır", async () => {
    const csv = await payoutsCsv(db, org, ev);
    expect(csv.startsWith("﻿")).toBe(true);
    const lines = csv.slice(1).trim().split("\r\n");
    expect(lines[0]).toBe("Kişi;E-posta;Rol;Oturum;Tür;Dakika;Saat ücreti (TL);Tutar (TL);Durum;Gerekçe");
    expect(lines.some((l) => l.includes("S2") && l.includes("800,00") && l.includes("Ödendi"))).toBe(true);
    expect(await db.select().from(auditLogs).where(eq(auditLogs.action, "payout.exported"))).toHaveLength(1);
  });
});
