import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { attendance, events } from "@/server/db/schema";
import { InvalidTokenError } from "@/server/errors";
import { checkIn, createSession, issueQr } from "@/server/services/attendance";
import { loadActor } from "@/server/services/auth";
import { freshDb, makeUser } from "../helpers";

describe("AT-08 Süresi dolmuş QR ile yoklama reddedilir", () => {
  let db: Db; let ev: string; let teacher: Actor; let student: Actor; let sessionId: string;
  const start = new Date("2027-02-01T09:00:00Z");
  const sec = (s: number) => new Date(start.getTime() + s * 1000);

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select().from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    const org = await loadActor(db, (await makeUser(db, "q-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    teacher = await loadActor(db, (await makeUser(db, "q-egitmen@balikesir.edu.tr", [{ role: "instructor", eventId: ev }])).id);
    student = await loadActor(db, (await makeUser(db, "q-ogr@ogr.balikesir.edu.tr", [{ role: "participant", eventId: ev }])).id);
    ({ id: sessionId } = await createSession(db, org, ev, { title: "Unity'ye giriş", startsAt: start, endsAt: sec(7200), instructorEmail: "q-egitmen@balikesir.edu.tr" }));
  });

  it("kod ayardaki süre (30 sn) kadar geçerli; süresi geçince 410 ve kayıt yazılmaz", async () => {
    const qr = await issueQr(db, teacher, sessionId, sec(0));
    expect(qr.ttlSeconds).toBe(30);
    expect(qr.expiresAt.getTime()).toBe(sec(30).getTime());
    await expect(checkIn(db, student, qr.code, sec(31))).rejects.toBeInstanceOf(InvalidTokenError);
    await expect(checkIn(db, student, qr.code, sec(30))).rejects.toBeInstanceOf(InvalidTokenError);
    expect(await db.select().from(attendance).where(eq(attendance.sessionId, sessionId))).toHaveLength(0);
  });

  it("uydurma ya da bozuk kod 410", async () => {
    await expect(checkIn(db, student, "uydurma-kod", sec(1))).rejects.toBeInstanceOf(InvalidTokenError);
    await expect(checkIn(db, student, "", sec(1))).rejects.toBeInstanceOf(InvalidTokenError);
  });

  it("ekran kodu yenilese de önceki kod kendi süresi dolana kadar geçerlidir", async () => {
    const old = await issueQr(db, teacher, sessionId, sec(100));
    await issueQr(db, teacher, sessionId, sec(125));
    await expect(checkIn(db, student, old.code, sec(128))).resolves.toMatchObject({ status: "present" });
  });
});
