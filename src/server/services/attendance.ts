import { and, asc, count, eq, gt, inArray } from "drizzle-orm";
import { can, type Actor } from "../auth/can";
import { randomToken, tokenHash } from "../auth/tokens";
import type { Db } from "../db/client";
import { attendance, attendanceChanges, attendanceCodes, auditLogs, eventRoleAssignments, events, sessionInstructors, trainingSessions, users } from "../db/schema";
import { ConflictError, ForbiddenError, InvalidTokenError, NotFoundError, ValidationError, isUniqueViolation } from "../errors";
import { markInput, sessionInput, type AttendanceStatus } from "./attendance.schema";
import { getEventSettings } from "./event-settings";
import { parse } from "./validation";

/** Başlangıçtan bu kadar sonra okutan "geç" sayılır. */
export const LATE_AFTER_MS = 15 * 60_000;
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

async function sessionOf(db: Db, sessionId: string) {
  if (!isUuid(sessionId)) throw new NotFoundError("Oturum bulunamadı.");
  const [s] = await db.select().from(trainingSessions).where(eq(trainingSessions.id, sessionId));
  if (!s) throw new NotFoundError("Oturum bulunamadı.");
  return s;
}

function isParticipant(actor: Actor, eventId: string) {
  return actor.roles.some((r) => r.role === "participant" && r.eventId === eventId);
}

async function participantIds(db: Db, eventId: string) {
  return db.select({ userId: users.id, fullName: users.fullName }).from(eventRoleAssignments)
    .innerJoin(users, eq(users.id, eventRoleAssignments.userId))
    .where(and(eq(eventRoleAssignments.eventId, eventId), eq(eventRoleAssignments.role, "participant")))
    .orderBy(asc(users.fullName));
}

export async function createSession(db: Db, actor: Actor, eventId: string, raw: unknown) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const input = parse(sessionInput, raw);
  let instructorId: string | null = null;
  if (input.instructorEmail) {
    const [row] = await db.select({ id: users.id }).from(users).innerJoin(eventRoleAssignments, eq(eventRoleAssignments.userId, users.id))
      .where(and(eq(users.email, input.instructorEmail), eq(eventRoleAssignments.eventId, eventId), inArray(eventRoleAssignments.role, ["instructor", "assistant_instructor"])));
    if (!row) throw new ValidationError("Eğitmen bulunamadı.", { instructorEmail: ["Bu e-postayla bu etkinlikte eğitmen ya da yardımcı eğitmen yok."] });
    instructorId = row.id;
  }
  const [s] = await db.insert(trainingSessions).values({ eventId, title: input.title, startsAt: input.startsAt, endsAt: input.endsAt, location: input.location, instructorId }).returning();
  if (instructorId) await db.insert(sessionInstructors).values({ sessionId: s!.id, userId: instructorId });
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "attendance.session_created", entity: "training_session", entityId: s!.id });
  return s!;
}

export async function deleteSession(db: Db, actor: Actor, sessionId: string) {
  const s = await sessionOf(db, sessionId);
  if (!can(actor, "event.manage", { eventId: s.eventId })) throw new ForbiddenError();
  const [c] = await db.select({ n: count() }).from(attendance).where(eq(attendance.sessionId, s.id));
  if ((c?.n ?? 0) > 0) throw new ConflictError("Yoklaması alınmış oturum silinemez.");
  await db.delete(trainingSessions).where(eq(trainingSessions.id, s.id));
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId: s.eventId, action: "attendance.session_deleted", entity: "training_session", entityId: s.id, data: { title: s.title } });
}

/** Etkinliğin oturumları + yoklama sayısı + eğitmen adı. */
export async function listSessions(db: Db, actor: Actor, eventId: string) {
  if (!can(actor, "attendance.manage", { eventId })) throw new ForbiddenError();
  const rows = await db.select({
    id: trainingSessions.id, title: trainingSessions.title, startsAt: trainingSessions.startsAt, endsAt: trainingSessions.endsAt,
    location: trainingSessions.location, instructorId: trainingSessions.instructorId, instructor: users.fullName,
  }).from(trainingSessions).leftJoin(users, eq(users.id, trainingSessions.instructorId))
    .where(eq(trainingSessions.eventId, eventId)).orderBy(asc(trainingSessions.startsAt));
  const counts = rows.length ? await db.select({ sessionId: attendance.sessionId, n: count() }).from(attendance)
    .where(and(inArray(attendance.sessionId, rows.map((r) => r.id)), inArray(attendance.status, ["present", "late"]))).groupBy(attendance.sessionId) : [];
  const by = new Map(counts.map((c) => [c.sessionId, c.n]));
  return rows.map((r) => ({ ...r, count: by.get(r.id) ?? 0 }));
}

/** Süreli QR kodu (FR-08.1). Ham kod yalnızca döner; DB'de özeti. */
export async function issueQr(db: Db, actor: Actor, sessionId: string, now = new Date()) {
  const s = await sessionOf(db, sessionId);
  if (!can(actor, "attendance.manage", { eventId: s.eventId })) throw new ForbiddenError();
  const { qrTtlSeconds } = (await getEventSettings(db, s.eventId)).attendance;
  const code = randomToken();
  const expiresAt = new Date(now.getTime() + qrTtlSeconds * 1000);
  await db.insert(attendanceCodes).values({ sessionId: s.id, codeHash: tokenHash(code), expiresAt, createdBy: actor.userId });
  return { code, expiresAt, ttlSeconds: qrTtlSeconds };
}

/** QR ile yoklama. Süresi dolmuş/bilinmeyen kod 410 (AT-08); ikinci kayıt 409 (AT-09). */
export async function checkIn(db: Db, actor: Actor, code: string, now = new Date()) {
  if (!code) throw new InvalidTokenError("QR kodu geçersiz.");
  const [c] = await db.select({ sessionId: attendanceCodes.sessionId }).from(attendanceCodes)
    .where(and(eq(attendanceCodes.codeHash, tokenHash(code)), gt(attendanceCodes.expiresAt, now)));
  if (!c) throw new InvalidTokenError("QR kodunun süresi doldu ya da kod geçersiz; ekrandaki güncel kodu yeniden okut.");
  const s = await sessionOf(db, c.sessionId);
  if (!isParticipant(actor, s.eventId)) throw new ForbiddenError("Bu etkinliğin katılımcısı değilsin.");
  const status: AttendanceStatus = now.getTime() > s.startsAt.getTime() + LATE_AFTER_MS ? "late" : "present";
  try {
    await db.insert(attendance).values({ sessionId: s.id, userId: actor.userId, status, method: "qr", recordedBy: actor.userId, recordedAt: now });
  } catch (err) {
    if (isUniqueViolation(err)) throw new ConflictError("Bu oturum için yoklaman zaten alınmış.");
    throw err;
  }
  return { status, sessionTitle: s.title, sessionId: s.id };
}

/** Manuel yoklama ya da düzeltme (FR-08.3). Değişiklik geçmişe ve denetime yazılır. */
export async function markAttendance(db: Db, actor: Actor, sessionId: string, userId: string, status: string, note?: string | null, now = new Date()) {
  const s = await sessionOf(db, sessionId);
  if (!can(actor, "attendance.manage", { eventId: s.eventId })) throw new ForbiddenError();
  const input = parse(markInput, { status, note: note ?? undefined });
  if (!isUuid(userId)) throw new ValidationError("Katılımcı bulunamadı.");
  const [p] = await db.select({ id: eventRoleAssignments.id }).from(eventRoleAssignments)
    .where(and(eq(eventRoleAssignments.userId, userId), eq(eventRoleAssignments.eventId, s.eventId), eq(eventRoleAssignments.role, "participant")));
  if (!p) throw new ValidationError("Bu kişi etkinliğin katılımcısı değil.");
  return db.transaction(async (tx) => {
    const [cur] = await tx.select().from(attendance).where(and(eq(attendance.sessionId, s.id), eq(attendance.userId, userId))).for("update");
    if (!cur) {
      const [row] = await tx.insert(attendance).values({ sessionId: s.id, userId, status: input.status, method: "manual", recordedBy: actor.userId, recordedAt: now, note: input.note }).returning();
      return row!;
    }
    if (cur.status === input.status && (cur.note ?? null) === input.note) return cur;
    const [row] = await tx.update(attendance).set({ status: input.status, method: "manual", recordedBy: actor.userId, recordedAt: now, note: input.note }).where(eq(attendance.id, cur.id)).returning();
    if (cur.status !== input.status) {
      await tx.insert(attendanceChanges).values({ attendanceId: cur.id, changedBy: actor.userId, fromStatus: cur.status, toStatus: input.status, note: input.note, changedAt: now });
      await tx.insert(auditLogs).values({ actorId: actor.userId, eventId: s.eventId, action: "attendance.corrected", entity: "attendance", entityId: cur.id, data: { from: cur.status, to: input.status } });
    }
    return row!;
  });
}

/** SCR-09 listesi: etkinliğin katılımcıları + bu oturumdaki durumları. */
export async function sessionRoster(db: Db, actor: Actor, sessionId: string) {
  const s = await sessionOf(db, sessionId);
  if (!can(actor, "attendance.manage", { eventId: s.eventId })) throw new ForbiddenError();
  const people = await participantIds(db, s.eventId);
  const marks = await db.select({
    id: attendance.id, userId: attendance.userId, status: attendance.status, method: attendance.method, note: attendance.note, recordedAt: attendance.recordedAt,
  }).from(attendance).where(eq(attendance.sessionId, s.id));
  const changes = marks.length ? await db.select({ attendanceId: attendanceChanges.attendanceId, n: count() }).from(attendanceChanges)
    .where(inArray(attendanceChanges.attendanceId, marks.map((m) => m.id))).groupBy(attendanceChanges.attendanceId) : [];
  const ch = new Map(changes.map((c) => [c.attendanceId, c.n]));
  const by = new Map(marks.map((m) => [m.userId, { ...m, changes: ch.get(m.id) ?? 0 }]));
  const [ev] = await db.select({ name: events.name }).from(events).where(eq(events.id, s.eventId));
  return {
    session: { ...s, eventName: ev?.name ?? "" },
    rows: people.map((p) => {
      const m = by.get(p.userId);
      return { userId: p.userId, fullName: p.fullName, status: m?.status ?? null, method: m?.method ?? null, note: m?.note ?? null, recordedAt: m?.recordedAt ?? null, changes: m?.changes ?? 0 };
    }),
  };
}

type Mark = { sessionId: string; userId: string; status: AttendanceStatus };

/** Devam oranı: bitmiş oturumlar; mazeret paydadan düşer; kayıtsız bitmiş oturum gelmedi sayılır (FR-08.4). */
function rateOf(ended: string[], marks: Mark[]) {
  const st = new Map(marks.map((m) => [m.sessionId, m.status]));
  let attended = 0; let excused = 0;
  for (const id of ended) {
    const v = st.get(id);
    if (v === "present" || v === "late") attended++;
    else if (v === "excused") excused++;
  }
  const counted = ended.length - excused;
  return { attended, counted, rate: counted > 0 ? Math.round((attended / counted) * 100) : null };
}

async function eventMarks(db: Db, eventId: string, now: Date) {
  const sessions = await db.select({ id: trainingSessions.id, title: trainingSessions.title, startsAt: trainingSessions.startsAt, endsAt: trainingSessions.endsAt })
    .from(trainingSessions).where(eq(trainingSessions.eventId, eventId)).orderBy(asc(trainingSessions.startsAt));
  const ids = sessions.map((s) => s.id);
  const marks: Mark[] = ids.length ? await db.select({ sessionId: attendance.sessionId, userId: attendance.userId, status: attendance.status }).from(attendance).where(inArray(attendance.sessionId, ids)) : [];
  const ended = sessions.filter((s) => s.endsAt <= now).map((s) => s.id);
  const { thresholdPercent } = (await getEventSettings(db, eventId)).attendance;
  return { sessions, marks, ended, threshold: thresholdPercent };
}

/** İç hesap (yetkiyi çağıran denetler): katılımcı başına devam oranı. Sertifika koşulu (FR-16.1) bunu kullanır. */
export async function participantRates(db: Db, eventId: string, now = new Date()) {
  const { marks, ended } = await eventMarks(db, eventId, now);
  return new Map((await participantIds(db, eventId)).map((p) => [p.userId, { fullName: p.fullName, ...rateOf(ended, marks.filter((m) => m.userId === p.userId)), ended: ended.length }]));
}

/** Organizatör raporu: eşik altındakiler üstte. */
export async function attendanceReport(db: Db, actor: Actor, eventId: string, now = new Date()) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const { marks, ended, threshold, sessions } = await eventMarks(db, eventId, now);
  const rows = (await participantIds(db, eventId)).map((p) => {
    const r = rateOf(ended, marks.filter((m) => m.userId === p.userId));
    return { ...p, ...r, warn: r.rate !== null && r.rate < threshold };
  }).sort((a, b) => Number(b.warn) - Number(a.warn) || (a.rate ?? 101) - (b.rate ?? 101) || a.fullName.localeCompare(b.fullName, "tr"));
  return { threshold, ended: ended.length, total: sessions.length, rows };
}

/** Katılımcının kendi devamı (SCR-07 kartı). */
export async function myAttendance(db: Db, actor: Actor, eventId: string, now = new Date()) {
  if (!isParticipant(actor, eventId)) throw new ForbiddenError();
  const { sessions, marks, ended, threshold } = await eventMarks(db, eventId, now);
  const mine = marks.filter((m) => m.userId === actor.userId);
  const r = rateOf(ended, mine);
  const st = new Map(mine.map((m) => [m.sessionId, m.status]));
  return {
    ...r, threshold, warn: r.rate !== null && r.rate < threshold,
    sessions: sessions.map((s) => ({ ...s, status: st.get(s.id) ?? (s.endsAt <= now ? "absent" as const : null) })),
  };
}
