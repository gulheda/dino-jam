import { and, asc, count, eq, inArray } from "drizzle-orm";
import { can, type Actor } from "../auth/can";
import { randomToken } from "../auth/tokens";
import type { Db } from "../db/client";
import {
  attendance, auditLogs, emailOutbox, eventRoleAssignments, events, sessionFeedback, sessionInstructors, sessionMaterials, sessionQuestions, trainingSessions, users, workLogs,
} from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import type { BlobStore } from "../storage";
import { detectMaterial, extOf, MATERIAL_MAX_BYTES } from "@/lib/material";
import { validatePdf } from "../files/pdf";
import { safeExternalUrl } from "@/lib/game-package";
import { answerInput, cancelReason, materialInput, questionInput, ratingInput, sessionPlanInput } from "./training.schema";
import { parse } from "./validation";

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
type Conn = Db;
const fmt = (d: Date) => d.toLocaleString("tr-TR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Istanbul" });

const STAFF_ROLES = ["instructor", "assistant_instructor"] as const;

function viewer(actor: Actor, eventId: string) {
  return can(actor, "event.manage", { eventId }) || actor.roles.some((r) => r.eventId === eventId && (r.role === "participant" || (STAFF_ROLES as readonly string[]).includes(r.role)));
}
const isParticipant = (actor: Actor, eventId: string) => actor.roles.some((r) => r.role === "participant" && r.eventId === eventId);

async function sessionOf(db: Conn, sessionId: string) {
  if (!isUuid(sessionId)) throw new NotFoundError("Oturum bulunamadı.");
  const [s] = await db.select().from(trainingSessions).where(eq(trainingSessions.id, sessionId));
  if (!s) throw new NotFoundError("Oturum bulunamadı.");
  return s;
}

async function instructorsOf(db: Conn, sessionIds: string[]) {
  if (sessionIds.length === 0) return [];
  return db.select({ sessionId: sessionInstructors.sessionId, userId: users.id, fullName: users.fullName })
    .from(sessionInstructors).innerJoin(users, eq(users.id, sessionInstructors.userId))
    .where(inArray(sessionInstructors.sessionId, sessionIds)).orderBy(asc(users.fullName));
}

/** Oturumun eğitmenlerinden biri ya da organizatör. */
async function isSessionStaff(db: Conn, actor: Actor, s: { id: string; eventId: string }) {
  if (can(actor, "event.manage", { eventId: s.eventId })) return true;
  const [r] = await db.select({ u: sessionInstructors.userId }).from(sessionInstructors).where(and(eq(sessionInstructors.sessionId, s.id), eq(sessionInstructors.userId, actor.userId)));
  return !!r;
}

/** Görüntüleyemeyen için oturum yokmuş gibi davranılır. */
async function visibleSession(db: Conn, actor: Actor, sessionId: string) {
  const s = await sessionOf(db, sessionId);
  if (!viewer(actor, s.eventId)) throw new NotFoundError("Oturum bulunamadı.");
  return s;
}

async function validInstructors(db: Conn, eventId: string, ids: string[]) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.some((i) => !isUuid(i))) throw new ValidationError("Eğitmen geçersiz.", { instructorIds: ["Listeden eğitmen seç."] });
  if (unique.length === 0) return unique;
  const rows = await db.selectDistinct({ userId: eventRoleAssignments.userId }).from(eventRoleAssignments)
    .where(and(eq(eventRoleAssignments.eventId, eventId), inArray(eventRoleAssignments.userId, unique), inArray(eventRoleAssignments.role, [...STAFF_ROLES])));
  if (rows.length !== unique.length) throw new ValidationError("Eğitmen geçersiz.", { instructorIds: ["Seçilenlerden biri bu etkinlikte eğitmen değil."] });
  return unique;
}

/** Bildirim alıcıları: etkinliğin katılımcıları + oturum eğitmenleri; işlemi yapan hariç. */
async function recipients(tx: Conn, eventId: string, instructorIds: string[], exclude: string) {
  const parts = await tx.selectDistinct({ userId: users.id, email: users.email }).from(eventRoleAssignments).innerJoin(users, eq(users.id, eventRoleAssignments.userId))
    .where(and(eq(eventRoleAssignments.eventId, eventId), eq(eventRoleAssignments.role, "participant")));
  const staff = instructorIds.length ? await tx.select({ userId: users.id, email: users.email }).from(users).where(inArray(users.id, instructorIds)) : [];
  const by = new Map([...parts, ...staff].filter((r) => r.userId !== exclude).map((r) => [r.userId, r.email]));
  return [...by.values()];
}

// ── Planlama (FR-06.1) ─────────────────────────────────────

export async function planSession(db: Db, actor: Actor, eventId: string, raw: unknown, now = new Date()) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const input = parse(sessionPlanInput, raw, "Oturumda düzeltilmesi gereken alanlar var.");
  const ids = await validInstructors(db, eventId, input.instructorIds);
  return db.transaction(async (tx) => {
    const [s] = await tx.insert(trainingSessions).values({
      eventId, title: input.title, description: input.description, startsAt: input.startsAt, endsAt: input.endsAt, location: input.location, instructorId: ids[0] ?? null, updatedAt: now,
    }).returning();
    if (ids.length) await tx.insert(sessionInstructors).values(ids.map((userId) => ({ sessionId: s!.id, userId })));
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "training.session_planned", entity: "training_session", entityId: s!.id });
    return s!;
  });
}

const NOTIFY_FIELDS = ["title", "startsAt", "endsAt", "location", "instructors"];

export async function updateSession(db: Db, actor: Actor, sessionId: string, raw: unknown, now = new Date()) {
  const s0 = await sessionOf(db, sessionId);
  if (!can(actor, "event.manage", { eventId: s0.eventId })) throw new ForbiddenError();
  const input = parse(sessionPlanInput, raw, "Oturumda düzeltilmesi gereken alanlar var.");
  const ids = await validInstructors(db, s0.eventId, input.instructorIds);
  return db.transaction(async (tx) => {
    const [s] = await tx.select().from(trainingSessions).where(eq(trainingSessions.id, sessionId)).for("update");
    const before = (await tx.select({ userId: sessionInstructors.userId }).from(sessionInstructors).where(eq(sessionInstructors.sessionId, sessionId))).map((r) => r.userId).sort();
    const fields: string[] = [];
    if (s!.title !== input.title) fields.push("title");
    if (s!.description !== input.description) fields.push("description");
    if (s!.startsAt.getTime() !== input.startsAt.getTime()) fields.push("startsAt");
    if (s!.endsAt.getTime() !== input.endsAt.getTime()) fields.push("endsAt");
    if ((s!.location ?? null) !== input.location) fields.push("location");
    if (before.join() !== [...ids].sort().join()) fields.push("instructors");
    if (fields.length === 0) return { notified: 0, fields };

    await tx.update(trainingSessions).set({ title: input.title, description: input.description, startsAt: input.startsAt, endsAt: input.endsAt, location: input.location, instructorId: ids[0] ?? null, updatedAt: now })
      .where(eq(trainingSessions.id, sessionId));
    if (fields.includes("instructors")) {
      await tx.delete(sessionInstructors).where(eq(sessionInstructors.sessionId, sessionId));
      if (ids.length) await tx.insert(sessionInstructors).values(ids.map((userId) => ({ sessionId, userId })));
    }
    let notified = 0;
    if (fields.some((f) => NOTIFY_FIELDS.includes(f))) {
      const [e] = await tx.select({ name: events.name }).from(events).where(eq(events.id, s!.eventId));
      const to = await recipients(tx as unknown as Db, s!.eventId, [...new Set([...before, ...ids])], actor.userId);
      const payload = { event: e!.name, title: input.title, when: fmt(input.startsAt), location: input.location ?? "", link: `/egitim/${sessionId}` };
      if (to.length) await tx.insert(emailOutbox).values(to.map((toAddress) => ({ toAddress, template: "session_changed", payload, eventId: s!.eventId, runAt: now })));
      notified = to.length;
    }
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId: s!.eventId, action: "training.session_updated", entity: "training_session", entityId: sessionId, data: { fields, notified } });
    return { notified, fields };
  });
}

export async function cancelSession(db: Db, actor: Actor, sessionId: string, rawReason: unknown, now = new Date()) {
  const s = await sessionOf(db, sessionId);
  if (!can(actor, "event.manage", { eventId: s.eventId })) throw new ForbiddenError();
  const reason = parse(cancelReason, rawReason, "Gerekçe yaz.");
  return db.transaction(async (tx) => {
    const [a] = await tx.select({ n: count() }).from(attendance).where(eq(attendance.sessionId, sessionId));
    const [w] = await tx.select({ n: count() }).from(workLogs).where(eq(workLogs.sessionId, sessionId));
    if ((a?.n ?? 0) > 0 || (w?.n ?? 0) > 0) throw new ConflictError("Yoklaması ya da süre kaydı olan oturum iptal edilemez.");
    const ids = (await tx.select({ userId: sessionInstructors.userId }).from(sessionInstructors).where(eq(sessionInstructors.sessionId, sessionId))).map((r) => r.userId);
    const [e] = await tx.select({ name: events.name }).from(events).where(eq(events.id, s.eventId));
    const to = await recipients(tx as unknown as Db, s.eventId, ids, actor.userId);
    if (to.length) {
      await tx.insert(emailOutbox).values(to.map((toAddress) => ({ toAddress, template: "session_cancelled", payload: { event: e!.name, title: s.title, when: fmt(s.startsAt), reason }, eventId: s.eventId, runAt: now })));
    }
    await tx.delete(trainingSessions).where(eq(trainingSessions.id, sessionId));
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId: s.eventId, action: "training.session_cancelled", entity: "training_session", entityId: sessionId, data: { title: s.title, reason, notified: to.length } });
    return { notified: to.length };
  });
}

// ── Takvim ve detay (SCR-08) ───────────────────────────────

export type SessionState = "upcoming" | "now" | "done";
const stateOf = (s: { startsAt: Date; endsAt: Date }, now: Date): SessionState => (now < s.startsAt ? "upcoming" : now < s.endsAt ? "now" : "done");

export async function listSchedule(db: Db, actor: Actor, eventId: string, now = new Date()) {
  if (!viewer(actor, eventId)) throw new ForbiddenError();
  const rows = await db.select({ id: trainingSessions.id, title: trainingSessions.title, description: trainingSessions.description, startsAt: trainingSessions.startsAt, endsAt: trainingSessions.endsAt, location: trainingSessions.location })
    .from(trainingSessions).where(eq(trainingSessions.eventId, eventId)).orderBy(asc(trainingSessions.startsAt));
  const ids = rows.map((r) => r.id);
  const [ins, mats, qs, mine] = ids.length ? await Promise.all([
    instructorsOf(db, ids),
    db.select({ sessionId: sessionMaterials.sessionId, n: count() }).from(sessionMaterials).where(inArray(sessionMaterials.sessionId, ids)).groupBy(sessionMaterials.sessionId),
    db.select({ sessionId: sessionQuestions.sessionId, n: count() }).from(sessionQuestions).where(inArray(sessionQuestions.sessionId, ids)).groupBy(sessionQuestions.sessionId),
    db.select({ sessionId: sessionFeedback.sessionId, rating: sessionFeedback.rating }).from(sessionFeedback).where(and(inArray(sessionFeedback.sessionId, ids), eq(sessionFeedback.userId, actor.userId))),
  ]) : [[], [], [], []];
  const m = new Map(mats.map((x) => [x.sessionId, x.n]));
  const q = new Map(qs.map((x) => [x.sessionId, x.n]));
  const r = new Map(mine.map((x) => [x.sessionId, x.rating]));
  return rows.map((s) => {
    const instructors = ins.filter((i) => i.sessionId === s.id).map(({ userId, fullName }) => ({ userId, fullName }));
    return { ...s, state: stateOf(s, now), instructors, isMine: instructors.some((i) => i.userId === actor.userId), materials: m.get(s.id) ?? 0, questions: q.get(s.id) ?? 0, myRating: r.get(s.id) ?? null };
  });
}

export async function getSessionDetail(db: Db, actor: Actor, sessionId: string, now = new Date()) {
  const s = await visibleSession(db, actor, sessionId);
  const staff = await isSessionStaff(db, actor, s);
  const [ins, materials, questions, [ev]] = await Promise.all([
    instructorsOf(db, [s.id]),
    db.select({ id: sessionMaterials.id, kind: sessionMaterials.kind, title: sessionMaterials.title, contentType: sessionMaterials.contentType, sizeBytes: sessionMaterials.sizeBytes, url: sessionMaterials.url, createdAt: sessionMaterials.createdAt })
      .from(sessionMaterials).where(eq(sessionMaterials.sessionId, s.id)).orderBy(asc(sessionMaterials.createdAt)),
    db.select({ id: sessionQuestions.id, body: sessionQuestions.body, answer: sessionQuestions.answer, answeredAt: sessionQuestions.answeredAt, createdAt: sessionQuestions.createdAt, askedBy: users.fullName, mine: eq(sessionQuestions.userId, actor.userId) })
      .from(sessionQuestions).leftJoin(users, eq(users.id, sessionQuestions.userId)).where(eq(sessionQuestions.sessionId, s.id)).orderBy(asc(sessionQuestions.createdAt)),
    db.select({ name: events.name }).from(events).where(eq(events.id, s.eventId)),
  ]);
  let feedback: { average: number; count: number; comments: string[] } | null = null;
  if (staff) {
    // İsimsiz özet: kullanıcı kimliği seçilmez.
    const rows = await db.select({ rating: sessionFeedback.rating, comment: sessionFeedback.comment }).from(sessionFeedback)
      .where(eq(sessionFeedback.sessionId, s.id)).orderBy(asc(sessionFeedback.createdAt));
    feedback = { average: rows.length ? Math.round((rows.reduce((a, b) => a + b.rating, 0) / rows.length) * 10) / 10 : 0, count: rows.length, comments: rows.map((x) => x.comment).filter(Boolean) };
  }
  const [myRating] = await db.select({ rating: sessionFeedback.rating, comment: sessionFeedback.comment }).from(sessionFeedback)
    .where(and(eq(sessionFeedback.sessionId, s.id), eq(sessionFeedback.userId, actor.userId)));
  const participant = isParticipant(actor, s.eventId);
  const { instructorId: _lead, ...session } = s;
  return {
    session, eventName: ev!.name, state: stateOf(s, now), instructors: ins.map(({ userId, fullName }) => ({ userId, fullName })),
    materials, questions: questions.map((q) => ({ ...q, mine: !!q.mine })), feedback, myRating: myRating ?? null,
    canManage: staff, canAsk: participant, canRate: participant && now >= s.startsAt,
  };
}

// ── Materyal (FR-06.2) ─────────────────────────────────────

export async function addMaterial(db: Db, actor: Actor, sessionId: string, raw: unknown, upload: { name: string; bytes: Uint8Array } | undefined, store: BlobStore) {
  const s = await sessionOf(db, sessionId);
  if (!(await isSessionStaff(db, actor, s))) throw new ForbiddenError("Bu oturumun eğitmeni değilsin.");
  const input = parse(materialInput, raw, "Materyalde düzeltilmesi gereken alanlar var.");
  let row: typeof sessionMaterials.$inferInsert;
  let key: string | null = null;
  if (upload && upload.bytes.byteLength > 0) {
    const t = detectMaterial(upload.name, upload.bytes);
    if ("error" in t) throw new ValidationError("Dosya kabul edilmedi.", { file: [t.error] });
    // PDF'ler başvurudaki kuralla taranır: betik, ek dosya, dış eylem yok (AT-19 ile aynı).
    if (t.contentType === "application/pdf") {
      try { validatePdf(upload.name, upload.bytes, { field: "file", label: "Materyal", maxBytes: MATERIAL_MAX_BYTES }); }
      catch (e) { throw e instanceof ValidationError ? new ValidationError("Dosya kabul edilmedi.", e.fields) : e; }
    }
    key = `materials/${randomToken()}`;
    await store.put(key, upload.bytes);
    row = { sessionId, kind: "file", title: input.title, storageKey: key, contentType: t.contentType, sizeBytes: upload.bytes.byteLength, uploadedBy: actor.userId };
  } else if (input.url) {
    const url = safeExternalUrl(input.url);
    if (!url) throw new ValidationError("Bağlantı kabul edilmedi.", { url: ["Bağlantı https:// ile başlamalı."] });
    row = { sessionId, kind: "link", title: input.title, url, uploadedBy: actor.userId };
  } else {
    throw new ValidationError("Dosya seç ya da bağlantı gir.", { file: ["Dosya seç ya da aşağıya bağlantı gir."] });
  }
  try {
    const [m] = await db.insert(sessionMaterials).values(row).returning({ id: sessionMaterials.id });
    await db.insert(auditLogs).values({ actorId: actor.userId, eventId: s.eventId, action: "training.material_added", entity: "session_material", entityId: m!.id, data: { kind: row.kind } });
    return { id: m!.id };
  } catch (err) {
    if (key) await store.delete(key).catch(() => undefined);
    throw err;
  }
}

async function materialOf(db: Db, materialId: string) {
  if (!isUuid(materialId)) throw new NotFoundError("Materyal bulunamadı.");
  const [m] = await db.select({ m: sessionMaterials, eventId: trainingSessions.eventId }).from(sessionMaterials)
    .innerJoin(trainingSessions, eq(trainingSessions.id, sessionMaterials.sessionId)).where(eq(sessionMaterials.id, materialId));
  if (!m) throw new NotFoundError("Materyal bulunamadı.");
  return m;
}

export async function deleteMaterial(db: Db, actor: Actor, materialId: string, store: BlobStore) {
  const { m, eventId } = await materialOf(db, materialId);
  if (!(await isSessionStaff(db, actor, { id: m.sessionId, eventId }))) throw new ForbiddenError("Bu oturumun eğitmeni değilsin.");
  await db.delete(sessionMaterials).where(eq(sessionMaterials.id, m.id));
  if (m.storageKey) await store.delete(m.storageKey).catch(() => undefined);
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "training.material_deleted", entity: "session_material", entityId: m.id, data: { title: m.title } });
}

/** İndirme: yalnızca etkinliği görebilenler (ADR-0005); yoksa 404. */
export async function readMaterial(db: Db, actor: Actor, materialId: string, store: BlobStore) {
  const { m, eventId } = await materialOf(db, materialId);
  if (!viewer(actor, eventId) || m.kind !== "file" || !m.storageKey) throw new NotFoundError("Materyal bulunamadı.");
  const bytes = await store.get(m.storageKey);
  if (!bytes) throw new NotFoundError("Materyal bulunamadı.");
  const safe = m.title.replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 80) || "materyal";
  return { bytes, contentType: m.contentType ?? "application/octet-stream", filename: `${safe}.${extOf(m.contentType)}` };
}

// ── Soru-cevap ve değerlendirme ────────────────────────────

export async function askQuestion(db: Db, actor: Actor, sessionId: string, raw: unknown) {
  const s = await visibleSession(db, actor, sessionId);
  if (!isParticipant(actor, s.eventId)) throw new ForbiddenError("Soruları katılımcılar sorar.");
  const { body } = parse(questionInput, raw, "Soru eksik.");
  const [q] = await db.insert(sessionQuestions).values({ sessionId, userId: actor.userId, body }).returning({ id: sessionQuestions.id });
  return { id: q!.id };
}

export async function answerQuestion(db: Db, actor: Actor, questionId: string, raw: unknown, now = new Date()) {
  if (!isUuid(questionId)) throw new NotFoundError("Soru bulunamadı.");
  const [q] = await db.select({ id: sessionQuestions.id, sessionId: sessionQuestions.sessionId, eventId: trainingSessions.eventId })
    .from(sessionQuestions).innerJoin(trainingSessions, eq(trainingSessions.id, sessionQuestions.sessionId)).where(eq(sessionQuestions.id, questionId));
  if (!q) throw new NotFoundError("Soru bulunamadı.");
  if (!(await isSessionStaff(db, actor, { id: q.sessionId, eventId: q.eventId }))) throw new ForbiddenError("Bu oturumun eğitmeni değilsin.");
  const { answer } = parse(answerInput, raw, "Yanıt eksik.");
  await db.update(sessionQuestions).set({ answer, answeredBy: actor.userId, answeredAt: now }).where(eq(sessionQuestions.id, q.id));
}

export async function rateSession(db: Db, actor: Actor, sessionId: string, raw: unknown, now = new Date()) {
  const s = await visibleSession(db, actor, sessionId);
  if (!isParticipant(actor, s.eventId)) throw new ForbiddenError("Oturumu katılımcılar değerlendirir.");
  const input = parse(ratingInput, raw, "Puan eksik.");
  if (now < s.startsAt) throw new ConflictError("Değerlendirme oturum başlayınca açılır.");
  await db.insert(sessionFeedback).values({ sessionId, userId: actor.userId, rating: input.rating, comment: input.comment, updatedAt: now })
    .onConflictDoUpdate({ target: [sessionFeedback.sessionId, sessionFeedback.userId], set: { rating: input.rating, comment: input.comment, updatedAt: now } });
}

/** Panel kartı: bir sonraki (ya da süren) oturum. */
export async function nextSession(db: Db, actor: Actor, eventId: string, now = new Date()) {
  if (!viewer(actor, eventId)) return null;
  const list = await listSchedule(db, actor, eventId, now);
  return { next: list.find((s) => s.state !== "done") ?? null, total: list.length, done: list.filter((s) => s.state === "done").length };
}

/** Plan formundaki eğitmen seçenekleri. */
export async function eventInstructors(db: Db, actor: Actor, eventId: string) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  return db.selectDistinct({ userId: users.id, fullName: users.fullName, role: eventRoleAssignments.role }).from(eventRoleAssignments)
    .innerJoin(users, eq(users.id, eventRoleAssignments.userId))
    .where(and(eq(eventRoleAssignments.eventId, eventId), inArray(eventRoleAssignments.role, [...STAFF_ROLES]))).orderBy(asc(users.fullName));
}

/** Organizatör düzenleme ekranı için oturum + eğitmen kimlikleri. */
export async function getSessionForEdit(db: Db, actor: Actor, sessionId: string) {
  const s = await sessionOf(db, sessionId);
  if (!can(actor, "event.manage", { eventId: s.eventId })) throw new ForbiddenError();
  const ids = (await db.select({ userId: sessionInstructors.userId }).from(sessionInstructors).where(eq(sessionInstructors.sessionId, s.id))).map((r) => r.userId);
  return { ...s, instructorIds: ids };
}
