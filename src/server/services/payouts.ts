import { and, asc, eq, inArray, lte } from "drizzle-orm";
import { can, type Actor } from "../auth/can";
import type { Db } from "../db/client";
import { auditLogs, eventRoleAssignments, payRates, payouts, trainingSessions, users, workLogs, sessionInstructors } from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError, isUniqueViolation } from "../errors";
import { getEventSettings } from "./event-settings";
import { correctionInput, rateInput, workInput } from "./payouts.schema";
import { csvCell } from "./review";
import { parse } from "./validation";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Conn = Db | Tx;
type WorkRole = "instructor" | "assistant_instructor";
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

/** Tutar (kuruş) = dakika × saat ücreti / 60, yuvarlanır. */
export const amountOf = (minutes: number, hourlyKurus: number) => Math.round((minutes * hourlyKurus) / 60);
export const formatTl = (kurus: number) => (kurus / 100).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const csvTl = (kurus: number) => (kurus / 100).toFixed(2).replace(".", ",");

function manage(actor: Actor, eventId: string) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
}

async function eventRole(db: Conn, userId: string, eventId: string): Promise<WorkRole | null> {
  const rows = await db.select({ role: eventRoleAssignments.role }).from(eventRoleAssignments)
    .where(and(eq(eventRoleAssignments.userId, userId), eq(eventRoleAssignments.eventId, eventId), inArray(eventRoleAssignments.role, ["instructor", "assistant_instructor"])));
  if (rows.some((r) => r.role === "instructor")) return "instructor";
  return rows.length ? "assistant_instructor" : null;
}

/** Tarife çözümü: oturum+kişi > oturum > kişi > rol varsayılanı (FR-07.1). */
async function rateResolver(db: Conn, eventId: string) {
  const rates = await db.select().from(payRates).where(eq(payRates.eventId, eventId));
  const { instructorHourly, assistantHourly } = (await getEventSettings(db as Db, eventId)).payouts;
  return (sessionId: string, userId: string, role: WorkRole) =>
    rates.find((r) => r.sessionId === sessionId && r.userId === userId)?.hourlyKurus
    ?? rates.find((r) => r.sessionId === sessionId && r.userId === null)?.hourlyKurus
    ?? rates.find((r) => r.sessionId === null && r.userId === userId)?.hourlyKurus
    ?? (role === "instructor" ? instructorHourly : assistantHourly) * 100;
}

// ── Tarifeler ─────────────────────────────────────────────
export async function setRate(db: Db, actor: Actor, eventId: string, raw: unknown) {
  manage(actor, eventId);
  const input = parse(rateInput, raw);
  let userId: string | null = null;
  if (input.email) {
    const [u] = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email));
    if (!u || !(await eventRole(db, u.id, eventId))) throw new ValidationError("Kişi bulunamadı.", { email: ["Bu e-postayla bu etkinlikte eğitmen ya da yardımcı eğitmen yok."] });
    userId = u.id;
  }
  if (input.sessionId) {
    const [s] = await db.select({ id: trainingSessions.id }).from(trainingSessions).where(and(eq(trainingSessions.id, input.sessionId), eq(trainingSessions.eventId, eventId)));
    if (!s) throw new ValidationError("Oturum bulunamadı.", { sessionId: ["Bu etkinlikte böyle bir oturum yok."] });
  }
  const [row] = await db.insert(payRates).values({ eventId, userId, sessionId: input.sessionId, hourlyKurus: input.hourly, createdBy: actor.userId })
    .onConflictDoUpdate({ target: [payRates.eventId, payRates.userId, payRates.sessionId], set: { hourlyKurus: input.hourly, createdBy: actor.userId, createdAt: new Date() } })
    .returning();
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "payout.rate_set", entity: "pay_rate", entityId: row!.id, data: { userId, sessionId: input.sessionId, hourlyKurus: input.hourly } });
  return row!;
}

export async function removeRate(db: Db, actor: Actor, rateId: string) {
  if (!isUuid(rateId)) throw new NotFoundError("Tarife bulunamadı.");
  const [r] = await db.select().from(payRates).where(eq(payRates.id, rateId));
  if (!r) throw new NotFoundError("Tarife bulunamadı.");
  manage(actor, r.eventId);
  await db.delete(payRates).where(eq(payRates.id, r.id));
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId: r.eventId, action: "payout.rate_removed", entity: "pay_rate", entityId: r.id, data: { hourlyKurus: r.hourlyKurus } });
}

export async function listRates(db: Db, actor: Actor, eventId: string) {
  manage(actor, eventId);
  return db.select({ id: payRates.id, userId: payRates.userId, sessionId: payRates.sessionId, hourlyKurus: payRates.hourlyKurus, email: users.email, fullName: users.fullName, sessionTitle: trainingSessions.title })
    .from(payRates).leftJoin(users, eq(users.id, payRates.userId)).leftJoin(trainingSessions, eq(trainingSessions.id, payRates.sessionId))
    .where(eq(payRates.eventId, eventId)).orderBy(asc(users.fullName), asc(trainingSessions.startsAt));
}

// ── Süre kayıtları ────────────────────────────────────────
/** Bitmiş oturumların eğitmenine oturum süresiyle kayıt açar; var olanı değiştirmez. */
export async function syncWorkLogs(db: Db, eventId: string, now = new Date()) {
  const ended = await db.select().from(trainingSessions)
    .where(and(eq(trainingSessions.eventId, eventId), lte(trainingSessions.endsAt, now)));
  for (const s of ended) {
    // Çok eğitmenli oturum (FR-06.1): her eğitmen kendi rolüyle kayıt alır.
    const staff = (await db.select({ userId: sessionInstructors.userId }).from(sessionInstructors).where(eq(sessionInstructors.sessionId, s.id))).map((r) => r.userId);
    if (s.instructorId && !staff.includes(s.instructorId)) staff.push(s.instructorId);
    const planned = Math.round((s.endsAt.getTime() - s.startsAt.getTime()) / 60_000);
    for (const userId of staff) {
      const role = await eventRole(db, userId, eventId);
      if (!role) continue;
      await db.insert(workLogs).values({ sessionId: s.id, userId, role, plannedMinutes: planned, minutes: Math.min(planned, 1440) }).onConflictDoNothing();
    }
  }
}

async function sessionOf(db: Conn, sessionId: string) {
  if (!isUuid(sessionId)) throw new NotFoundError("Oturum bulunamadı.");
  const [s] = await db.select().from(trainingSessions).where(eq(trainingSessions.id, sessionId));
  if (!s) throw new NotFoundError("Oturum bulunamadı.");
  return s;
}

export async function recordWork(db: Db, actor: Actor, sessionId: string, raw: unknown, now = new Date()) {
  const s = await sessionOf(db, sessionId);
  manage(actor, s.eventId);
  const input = parse(workInput, raw);
  if (s.endsAt > now) throw new ConflictError("Oturum bitmeden süre kaydı girilemez.");
  const [u] = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email));
  const role = u ? await eventRole(db, u.id, s.eventId) : null;
  if (!u || !role) throw new ValidationError("Kişi bulunamadı.", { email: ["Bu e-postayla bu etkinlikte eğitmen ya da yardımcı eğitmen yok."] });
  const planned = Math.round((s.endsAt.getTime() - s.startsAt.getTime()) / 60_000);
  try {
    const [w] = await db.insert(workLogs).values({ sessionId: s.id, userId: u.id, role, plannedMinutes: planned, minutes: input.minutes }).returning();
    await db.insert(auditLogs).values({ actorId: actor.userId, eventId: s.eventId, action: "payout.work_recorded", entity: "work_log", entityId: w!.id, data: { minutes: input.minutes } });
    return w!;
  } catch (err) {
    if (isUniqueViolation(err)) throw new ConflictError("Bu kişinin bu oturum için süre kaydı zaten var; düzeltmeyi kullan.");
    throw err;
  }
}

async function logWithEvent(db: Conn, workLogId: string) {
  if (!isUuid(workLogId)) throw new NotFoundError("Süre kaydı bulunamadı.");
  const [row] = await db.select({ log: workLogs, eventId: trainingSessions.eventId }).from(workLogs)
    .innerJoin(trainingSessions, eq(trainingSessions.id, workLogs.sessionId)).where(eq(workLogs.id, workLogId));
  if (!row) throw new NotFoundError("Süre kaydı bulunamadı.");
  return row;
}

/**
 * Süre düzeltmesi (FR-07.3, AT-17). Bekleyen kayıtta dakika güncellenir; onaylı kayıtta onay anındaki
 * saat ücretiyle farkı içeren düzeltme hakedişi eklenir. Her durumda denetim kaydı.
 */
export async function correctMinutes(db: Db, actor: Actor, workLogId: string, raw: unknown, now = new Date()) {
  const pre = await logWithEvent(db, workLogId);
  manage(actor, pre.eventId);
  const input = parse(correctionInput, raw);
  return db.transaction(async (tx) => {
    const [log] = await tx.select().from(workLogs).where(eq(workLogs.id, workLogId)).for("update");
    if (log!.minutes === input.minutes) throw new ConflictError("Dakika zaten bu değerde.");
    let correctionId: string | undefined;
    if (log!.status === "approved") {
      const [regular] = await tx.select().from(payouts).where(and(eq(payouts.workLogId, log!.id), eq(payouts.kind, "regular")));
      const delta = input.minutes - log!.minutes;
      const [c] = await tx.insert(payouts).values({
        eventId: pre.eventId, userId: log!.userId, workLogId: log!.id, kind: "correction", minutes: delta,
        hourlyKurus: regular!.hourlyKurus, amountKurus: amountOf(delta, regular!.hourlyKurus), reason: input.reason, createdBy: actor.userId, createdAt: now,
      }).returning({ id: payouts.id });
      correctionId = c!.id;
    }
    await tx.update(workLogs).set({ minutes: input.minutes }).where(eq(workLogs.id, log!.id));
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId: pre.eventId, action: "payout.minutes_corrected", entity: "work_log", entityId: log!.id,
      data: { from: log!.minutes, to: input.minutes, reason: input.reason, ...(correctionId ? { correctionId } : {}) } });
    return { correctionId: correctionId ?? null };
  });
}

/** Onay: saat ücreti ve tutar bu anda dondurulur (FR-07.2, AT-16). */
export async function approveWork(db: Db, actor: Actor, workLogId: string, now = new Date()) {
  const pre = await logWithEvent(db, workLogId);
  manage(actor, pre.eventId);
  return db.transaction(async (tx) => {
    const [log] = await tx.select().from(workLogs).where(eq(workLogs.id, workLogId)).for("update");
    if (log!.status !== "pending") throw new ConflictError("Bu süre kaydı zaten onaylanmış.");
    const hourly = (await rateResolver(tx, pre.eventId))(log!.sessionId, log!.userId, log!.role);
    const [p] = await tx.insert(payouts).values({
      eventId: pre.eventId, userId: log!.userId, workLogId: log!.id, kind: "regular", minutes: log!.minutes,
      hourlyKurus: hourly, amountKurus: amountOf(log!.minutes, hourly), createdBy: actor.userId, createdAt: now,
    }).returning();
    await tx.update(workLogs).set({ status: "approved", approvedBy: actor.userId, approvedAt: now }).where(eq(workLogs.id, log!.id));
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId: pre.eventId, action: "payout.approved", entity: "payout", entityId: p!.id, data: { minutes: p!.minutes, hourlyKurus: hourly, amountKurus: p!.amountKurus } });
    return p!;
  });
}

export async function markPaid(db: Db, actor: Actor, payoutId: string, now = new Date()) {
  if (!isUuid(payoutId)) throw new NotFoundError("Hakediş bulunamadı.");
  const [p] = await db.select().from(payouts).where(eq(payouts.id, payoutId));
  if (!p) throw new NotFoundError("Hakediş bulunamadı.");
  manage(actor, p.eventId);
  const [done] = await db.update(payouts).set({ status: "paid", paidAt: now }).where(and(eq(payouts.id, p.id), eq(payouts.status, "approved"))).returning({ id: payouts.id });
  if (!done) throw new ConflictError("Bu hakediş zaten ödendi olarak işaretlenmiş.");
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId: p.eventId, action: "payout.paid", entity: "payout", entityId: p.id, data: { amountKurus: p.amountKurus } });
}

// ── Okuma ─────────────────────────────────────────────────
type Line = {
  workLogId: string; sessionId: string; sessionTitle: string; startsAt: Date; userId: string; fullName: string; email: string;
  role: WorkRole; plannedMinutes: number; minutes: number; status: "pending" | "approved" | "paid"; hourlyKurus: number; amountKurus: number;
  payoutId: string | null; corrections: { id: string; minutes: number; amountKurus: number; reason: string | null; status: "approved" | "paid"; createdAt: Date }[];
};

async function buildLines(db: Db, eventId: string, onlyUser?: string): Promise<Line[]> {
  const logs = await db.select({
    log: workLogs, sessionTitle: trainingSessions.title, startsAt: trainingSessions.startsAt, fullName: users.fullName, email: users.email,
  }).from(workLogs).innerJoin(trainingSessions, eq(trainingSessions.id, workLogs.sessionId)).innerJoin(users, eq(users.id, workLogs.userId))
    .where(and(eq(trainingSessions.eventId, eventId), onlyUser ? eq(workLogs.userId, onlyUser) : undefined))
    .orderBy(asc(trainingSessions.startsAt), asc(users.fullName));
  const ps = logs.length ? await db.select().from(payouts).where(inArray(payouts.workLogId, logs.map((l) => l.log.id))).orderBy(asc(payouts.createdAt)) : [];
  const rate = await rateResolver(db, eventId);
  return logs.map(({ log, ...l }) => {
    const mine = ps.filter((p) => p.workLogId === log.id);
    const regular = mine.find((p) => p.kind === "regular");
    const hourly = regular?.hourlyKurus ?? rate(log.sessionId, log.userId, log.role);
    return {
      workLogId: log.id, sessionId: log.sessionId, sessionTitle: l.sessionTitle, startsAt: l.startsAt, userId: log.userId, fullName: l.fullName, email: l.email,
      role: log.role, plannedMinutes: log.plannedMinutes, minutes: regular?.minutes ?? log.minutes, status: regular ? regular.status : "pending",
      hourlyKurus: hourly, amountKurus: regular?.amountKurus ?? amountOf(log.minutes, hourly), payoutId: regular?.id ?? null,
      corrections: mine.filter((p) => p.kind === "correction").map((p) => ({ id: p.id, minutes: p.minutes, amountKurus: p.amountKurus, reason: p.reason, status: p.status, createdAt: p.createdAt })),
    };
  });
}

function sums(lines: Line[]) {
  const t = { pendingKurus: 0, approvedKurus: 0, paidKurus: 0 };
  for (const l of lines) {
    if (l.status === "pending") t.pendingKurus += l.amountKurus;
    else t[l.status === "paid" ? "paidKurus" : "approvedKurus"] += l.amountKurus;
    for (const c of l.corrections) t[c.status === "paid" ? "paidKurus" : "approvedKurus"] += c.amountKurus;
  }
  return t;
}

/** Organizatör görünümü (SCR-24). Bekleyen tutar güncel tarifeyle tahmindir. */
export async function listPayouts(db: Db, actor: Actor, eventId: string, now = new Date()) {
  if (!can(actor, "payout.read", { eventId })) throw new ForbiddenError();
  await syncWorkLogs(db, eventId, now);
  const lines = await buildLines(db, eventId);
  const people = new Map<string, { userId: string; fullName: string; lines: Line[] }>();
  for (const l of lines) {
    const p = people.get(l.userId) ?? { userId: l.userId, fullName: l.fullName, lines: [] };
    p.lines.push(l); people.set(l.userId, p);
  }
  const totals = [...people.values()].map((p) => ({ userId: p.userId, fullName: p.fullName, ...sums(p.lines) })).sort((a, b) => a.fullName.localeCompare(b.fullName, "tr"));
  return { lines, totals, summary: sums(lines) };
}

/** Eğitmenin yalnızca kendi hakedişi (FR-07.4). */
export async function myPayouts(db: Db, actor: Actor, eventId: string, now = new Date()) {
  if (!actor.roles.some((r) => r.eventId === eventId && (r.role === "instructor" || r.role === "assistant_instructor"))) throw new ForbiddenError();
  await syncWorkLogs(db, eventId, now);
  const lines = await buildLines(db, eventId, actor.userId);
  return { lines, summary: sums(lines) };
}

/** Tek hakediş satırı: organizatör ya da sahibi (AT-18). */
export async function getPayout(db: Db, actor: Actor, payoutId: string) {
  if (!isUuid(payoutId)) throw new NotFoundError("Hakediş bulunamadı.");
  const [p] = await db.select().from(payouts).where(eq(payouts.id, payoutId));
  if (!p) throw new NotFoundError("Hakediş bulunamadı.");
  if (!can(actor, "payout.read", { eventId: p.eventId, ownerId: p.userId })) throw new ForbiddenError();
  return p;
}

const ROLE: Record<WorkRole, string> = { instructor: "Eğitmen", assistant_instructor: "Yardımcı eğitmen" };
const STATUS = { pending: "Bekliyor", approved: "Onaylı", paid: "Ödendi" } as const;

export async function payoutsCsv(db: Db, actor: Actor, eventId: string, now = new Date()) {
  const { lines } = await listPayouts(db, actor, eventId, now);
  const out = [["Kişi", "E-posta", "Rol", "Oturum", "Tür", "Dakika", "Saat ücreti (TL)", "Tutar (TL)", "Durum", "Gerekçe"].join(";")];
  for (const l of lines) {
    out.push([l.fullName, l.email, ROLE[l.role], l.sessionTitle, "Normal", String(l.minutes), csvTl(l.hourlyKurus), csvTl(l.amountKurus), STATUS[l.status], ""].map(csvCell).join(";"));
    for (const c of l.corrections) out.push([l.fullName, l.email, ROLE[l.role], l.sessionTitle, "Düzeltme", String(c.minutes), csvTl(l.hourlyKurus), csvTl(c.amountKurus), STATUS[c.status], c.reason ?? ""].map(csvCell).join(";"));
  }
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "payout.exported", entity: "event", entityId: eventId, data: { rows: out.length - 1 } });
  return "﻿" + out.join("\r\n") + "\r\n";
}

