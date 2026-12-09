import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { attendance, attendanceChanges, auditLogs, events } from "@/server/db/schema";
import { ConflictError, ForbiddenError, ValidationError } from "@/server/errors";
import {
  attendanceReport, checkIn, createSession, deleteSession, issueQr, listSessions, markAttendance, myAttendance, sessionRoster,
} from "@/server/services/attendance";
import { loadActor } from "@/server/services/auth";
import { updateEventSettings } from "@/server/services/event-settings";
import { freshDb, makeUser } from "../helpers";

describe("yoklama (FR-08)", () => {
  let db: Db; let ev: string; let ev26: string;
  let org: Actor; let teacher: Actor; let otherTeacher: Actor; let jury: Actor;
  let ali: Actor; let ayse: Actor; let outsider: Actor; let aliId: string; let ayseId: string;
  const day = (d: number, h = 9) => new Date(Date.UTC(2027, 1, d, h));

  beforeAll(async () => {
    db = await freshDb();
    const evs = await db.select().from(events);
    ev = evs.find((e) => e.slug === "dino-jam-2027")!.id;
    ev26 = evs.find((e) => e.slug === "dino-jam-2026")!.id;
    org = await loadActor(db, (await makeUser(db, "y-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    teacher = await loadActor(db, (await makeUser(db, "y-egt@balikesir.edu.tr", [{ role: "instructor", eventId: ev }])).id);
    otherTeacher = await loadActor(db, (await makeUser(db, "y-egt26@balikesir.edu.tr", [{ role: "instructor", eventId: ev26 }])).id);
    jury = await loadActor(db, (await makeUser(db, "y-juri@balikesir.edu.tr", [{ role: "jury", eventId: ev }])).id);
    const a = await makeUser(db, "ali@ogr.balikesir.edu.tr", [{ role: "participant", eventId: ev }]);
    const b = await makeUser(db, "ayse@ogr.balikesir.edu.tr", [{ role: "participant", eventId: ev }]);
    aliId = a.id; ayseId = b.id; ali = await loadActor(db, a.id); ayse = await loadActor(db, b.id);
    outsider = await loadActor(db, (await makeUser(db, "dis@ogr.balikesir.edu.tr", [{ role: "participant", eventId: ev26 }])).id);
  });

  it("oturum: bitiş başlangıçtan önce 422; eğitmen e-postası etkinlikte eğitmen değilse 422; yetkisiz 403", async () => {
    await expect(createSession(db, org, ev, { title: "Ters", startsAt: day(2, 12), endsAt: day(2, 10) })).rejects.toBeInstanceOf(ValidationError);
    await expect(createSession(db, org, ev, { title: "Yanlış eğitmen", startsAt: day(2), endsAt: day(2, 11), instructorEmail: "y-egt26@balikesir.edu.tr" })).rejects.toBeInstanceOf(ValidationError);
    await expect(createSession(db, teacher, ev, { title: "Eğitmen açamaz", startsAt: day(2), endsAt: day(2, 11) })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("QR: başka etkinliğin eğitmeni ve jüri kod üretemez; başka etkinliğin katılımcısı okutamaz", async () => {
    const s = await createSession(db, org, ev, { title: "Oturum 1", startsAt: day(1), endsAt: day(1, 11), instructorEmail: "y-egt@balikesir.edu.tr" });
    await expect(issueQr(db, otherTeacher, s.id, day(1))).rejects.toBeInstanceOf(ForbiddenError);
    await expect(issueQr(db, jury, s.id, day(1))).rejects.toBeInstanceOf(ForbiddenError);
    const qr = await issueQr(db, teacher, s.id, day(1));
    await expect(checkIn(db, outsider, qr.code, day(1))).rejects.toBeInstanceOf(ForbiddenError);
    expect(await listSessions(db, teacher, ev)).toEqual(expect.arrayContaining([expect.objectContaining({ id: s.id, title: "Oturum 1", count: 0 })]));
  });

  it("başlangıçtan 15 dk sonra okutan 'late'; öncesi 'present'", async () => {
    const s = await createSession(db, org, ev, { title: "Oturum 2", startsAt: day(2), endsAt: day(2, 11) });
    const early = await issueQr(db, org, s.id, new Date(day(2).getTime() + 10 * 60_000));
    expect(await checkIn(db, ali, early.code, new Date(day(2).getTime() + 10 * 60_000))).toMatchObject({ status: "present", sessionTitle: "Oturum 2" });
    const late = await issueQr(db, org, s.id, new Date(day(2).getTime() + 20 * 60_000));
    expect(await checkIn(db, ayse, late.code, new Date(day(2).getTime() + 20 * 60_000))).toMatchObject({ status: "late" });
  });

  it("manuel düzeltme: geçmişe ve denetime yazılır; aynı duruma tekrar işaretleme geçmiş üretmez", async () => {
    const s = await createSession(db, org, ev, { title: "Oturum 3", startsAt: day(3), endsAt: day(3, 11) });
    await markAttendance(db, teacher, s.id, aliId, "absent");
    await markAttendance(db, teacher, s.id, aliId, "excused", "Sınav çakışması");
    await markAttendance(db, teacher, s.id, aliId, "excused", "Sınav çakışması");
    const [row] = await db.select().from(attendance).where(and(eq(attendance.sessionId, s.id), eq(attendance.userId, aliId)));
    expect(row).toMatchObject({ status: "excused", method: "manual", note: "Sınav çakışması" });
    const ch = await db.select().from(attendanceChanges).where(eq(attendanceChanges.attendanceId, row!.id));
    expect(ch).toHaveLength(1);
    expect(ch[0]).toMatchObject({ fromStatus: "absent", toStatus: "excused", changedBy: teacher.userId });
    expect(await db.select().from(auditLogs).where(and(eq(auditLogs.action, "attendance.corrected"), eq(auditLogs.entityId, row!.id)))).toHaveLength(1);
    await expect(markAttendance(db, teacher, s.id, (await makeUser(db, "yabanci@x.test")).id, "present")).rejects.toBeInstanceOf(ValidationError);
    await expect(markAttendance(db, jury, s.id, aliId, "present")).rejects.toBeInstanceOf(ForbiddenError);
    const roster = await sessionRoster(db, teacher, s.id);
    expect(roster.rows.map((r) => r.fullName)).toEqual(expect.arrayContaining(["ali", "ayse"]));
    expect(roster.rows.find((r) => r.userId === aliId)).toMatchObject({ status: "excused", changes: 1 });
    expect(roster.rows.find((r) => r.userId === ayseId)).toMatchObject({ status: null });
  });

  it("devam oranı: bitmemiş oturum sayılmaz, mazeret paydadan düşer, kayıtsız bitmiş oturum gelmedi; eşik altı uyarı", async () => {
    // Oturum 1 (kimse yok), 2 (ali present, ayse late), 3 (ali excused) → day(10)'da hepsi bitti
    await createSession(db, org, ev, { title: "Gelecek", startsAt: day(20), endsAt: day(20, 11) });
    const now = day(10);
    const rep = await attendanceReport(db, org, ev, now);
    expect(rep.threshold).toBe(70);
    const a = rep.rows.find((r) => r.userId === aliId)!;
    const b = rep.rows.find((r) => r.userId === ayseId)!;
    expect(a).toMatchObject({ attended: 1, counted: 2, rate: 50, warn: true }); // 3 bitti − 1 mazeret
    expect(b).toMatchObject({ attended: 1, counted: 3, rate: 33, warn: true });
    expect(rep.rows[0]!.warn).toBe(true);
    await updateEventSettings(db, org, ev, "attendance", { thresholdPercent: 40, qrTtlSeconds: 30 });
    const rep2 = await attendanceReport(db, org, ev, now);
    expect(rep2.rows.find((r) => r.userId === aliId)!.warn).toBe(false);
    await expect(attendanceReport(db, teacher, ev, now)).rejects.toBeInstanceOf(ForbiddenError);

    const mine = await myAttendance(db, ali, ev, now);
    expect(mine).toMatchObject({ rate: 50, threshold: 40, warn: false });
    expect(mine.sessions.map((s) => s.title)).toContain("Gelecek");
    expect((await myAttendance(db, ali, ev, day(1, 8))).rate).toBeNull(); // henüz bitmiş oturum yok
  });

  it("yoklaması olan oturum silinemez; boş oturum silinir", async () => {
    const [withAtt] = (await listSessions(db, org, ev)).filter((s) => s.count > 0);
    await expect(deleteSession(db, org, withAtt!.id)).rejects.toBeInstanceOf(ConflictError);
    const empty = await createSession(db, org, ev, { title: "Silinecek", startsAt: day(25), endsAt: day(25, 10) });
    await deleteSession(db, org, empty.id);
    expect((await listSessions(db, org, ev)).find((s) => s.id === empty.id)).toBeUndefined();
  });
});
