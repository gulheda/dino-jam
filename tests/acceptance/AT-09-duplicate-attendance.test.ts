import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { attendance, events } from "@/server/db/schema";
import { ConflictError } from "@/server/errors";
import { checkIn, createSession, issueQr, markAttendance } from "@/server/services/attendance";
import { loadActor } from "@/server/services/auth";
import { freshDb, makeUser } from "../helpers";

describe("AT-09 Aynı oturuma mükerrer yoklama reddedilir", () => {
  let db: Db; let teacher: Actor; let student: Actor; let sessionId: string; let studentId: string;
  const start = new Date("2027-02-01T09:00:00Z");
  const sec = (s: number) => new Date(start.getTime() + s * 1000);

  beforeAll(async () => {
    db = await freshDb();
    const ev = (await db.select().from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    const org = await loadActor(db, (await makeUser(db, "d-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    teacher = await loadActor(db, (await makeUser(db, "d-egitmen@balikesir.edu.tr", [{ role: "instructor", eventId: ev }])).id);
    const u = await makeUser(db, "d-ogr@ogr.balikesir.edu.tr", [{ role: "participant", eventId: ev }]);
    studentId = u.id; student = await loadActor(db, u.id);
    ({ id: sessionId } = await createSession(db, org, ev, { title: "Piksel sanat", startsAt: start, endsAt: sec(3600) }));
  });

  const rows = () => db.select().from(attendance).where(and(eq(attendance.sessionId, sessionId), eq(attendance.userId, studentId)));

  it("aynı kodla ya da yeni kodla ikinci okutma 409; tek kayıt kalır", async () => {
    const qr = await issueQr(db, teacher, sessionId, sec(0));
    await checkIn(db, student, qr.code, sec(5));
    await expect(checkIn(db, student, qr.code, sec(6))).rejects.toBeInstanceOf(ConflictError);
    const qr2 = await issueQr(db, teacher, sessionId, sec(30));
    await expect(checkIn(db, student, qr2.code, sec(35))).rejects.toBeInstanceOf(ConflictError);
    expect(await rows()).toHaveLength(1);
  });

  it("eş zamanlı iki okutmadan yalnızca biri yazılır", async () => {
    await db.delete(attendance).where(eq(attendance.sessionId, sessionId));
    const qr = await issueQr(db, teacher, sessionId, sec(60));
    const r = await Promise.allSettled([checkIn(db, student, qr.code, sec(61)), checkIn(db, student, qr.code, sec(61))]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await rows()).toHaveLength(1);
  });

  it("veritabanı kısıtı doğrudan eklemeyi de engeller", async () => {
    await expect(db.insert(attendance).values({ sessionId, userId: studentId, status: "present", method: "manual" })).rejects.toThrow();
  });

  it("manuel işaretlenmiş kişi QR okutursa 409; manuel işaretleme mevcut kaydı günceller, ikinci satır açmaz", async () => {
    await markAttendance(db, teacher, sessionId, studentId, "excused", "Sağlık raporu");
    expect(await rows()).toHaveLength(1);
    const qr = await issueQr(db, teacher, sessionId, sec(90));
    await expect(checkIn(db, student, qr.code, sec(91))).rejects.toBeInstanceOf(ConflictError);
  });
});
