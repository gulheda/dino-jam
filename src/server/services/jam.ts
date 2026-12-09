import { and, asc, count, desc, eq, inArray, max, sql } from "drizzle-orm";
import { can, type Actor } from "../auth/can";
import type { Db } from "../db/client";
import { auditLogs, devlogs, events, jamExtensions, supportTickets, teamMembers, teamTasks, teams, users } from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { devlogInput, extendInput, replyInput, taskInput, taskStatusInput, themeInput, ticketInput } from "./jam.schema";
import { parse } from "./validation";

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
export type JamPhase = "unscheduled" | "waiting" | "revealed" | "running" | "ended";

function phaseOf(e: { themeRevealAt: Date | null; jamStartsAt: Date | null; jamEndsAt: Date | null }, now: Date): JamPhase {
  if (!e.themeRevealAt && !e.jamStartsAt) return "unscheduled";
  if (e.jamEndsAt && now >= e.jamEndsAt) return "ended";
  if (e.jamStartsAt && now >= e.jamStartsAt) return "running";
  if (e.themeRevealAt && now >= e.themeRevealAt) return "revealed";
  return "waiting";
}

/**
 * Jam durumu (SCR-12, API). Tema SQL'de koşullu okunur: açıklanma zamanı gelmeden
 * değer veritabanından hiç çıkmaz; rol fark etmez (AT-11).
 */
export async function getJamState(db: Db, actor: Actor | null, eventId: string, now = new Date()) {
  if (!isUuid(eventId)) throw new NotFoundError("Etkinlik bulunamadı.");
  const at = now.toISOString();
  const [e] = await db.select({
    id: events.id, name: events.name, slug: events.slug, status: events.status,
    themeRevealAt: events.themeRevealAt, jamStartsAt: events.jamStartsAt, jamEndsAt: events.jamEndsAt,
    theme: sql<string | null>`CASE WHEN ${events.themeRevealAt} IS NOT NULL AND ${events.themeRevealAt} <= ${at}::timestamptz THEN ${events.jamTheme} END`,
    hasTheme: sql<boolean>`${events.jamTheme} IS NOT NULL`,
  }).from(events).where(eq(events.id, eventId));
  if (!e || (e.status === "draft" && !can(actor, "event.manage", { eventId }))) throw new NotFoundError("Etkinlik bulunamadı.");
  const extensions = await db.select({ minutes: jamExtensions.minutes, reason: jamExtensions.reason, createdAt: jamExtensions.createdAt, toEndsAt: jamExtensions.toEndsAt })
    .from(jamExtensions).where(eq(jamExtensions.eventId, eventId)).orderBy(asc(jamExtensions.createdAt));
  return { ...e, phase: phaseOf(e, now), serverNow: now, extensions };
}

export async function setJamTheme(db: Db, actor: Actor, eventId: string, raw: unknown, now = new Date()) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const theme = parse(themeInput, raw, "Tema geçersiz.");
  await db.transaction(async (tx) => {
    const [e] = await tx.select({ status: events.status, themeRevealAt: events.themeRevealAt }).from(events).where(eq(events.id, eventId)).for("update");
    if (!e) throw new NotFoundError("Etkinlik bulunamadı.");
    if (e.status === "archived") throw new ConflictError("Arşivlenmiş etkinlik salt okunur.");
    if (e.themeRevealAt && e.themeRevealAt <= now) throw new ConflictError("Tema açıklandı; artık değiştirilemez.");
    await tx.update(events).set({ jamTheme: theme }).where(eq(events.id, eventId));
    // Denetime değer değil yalnızca uzunluk yazılır: denetim kaydı da bir okuma yoludur.
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "jam.theme_set", entity: "event", entityId: eventId, data: { length: theme.length } });
  });
  return { length: theme.length };
}

export async function extendJam(db: Db, actor: Actor, eventId: string, raw: unknown, now = new Date()) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const input = parse(extendInput, raw, "Uzatma bilgisi eksik.");
  return db.transaction(async (tx) => {
    const [e] = await tx.select({ jamEndsAt: events.jamEndsAt, status: events.status }).from(events).where(eq(events.id, eventId)).for("update");
    if (!e) throw new NotFoundError("Etkinlik bulunamadı.");
    if (e.status === "archived") throw new ConflictError("Arşivlenmiş etkinlik salt okunur.");
    if (!e.jamEndsAt) throw new ConflictError("Önce Etkinlik sekmesinde jam bitiş zamanını gir.");
    if (now >= e.jamEndsAt) throw new ConflictError("Jam bitti; süre uzatılamaz.");
    const to = new Date(e.jamEndsAt.getTime() + input.minutes * 60_000);
    await tx.update(events).set({ jamEndsAt: to }).where(eq(events.id, eventId));
    await tx.insert(jamExtensions).values({ eventId, minutes: input.minutes, reason: input.reason, fromEndsAt: e.jamEndsAt, toEndsAt: to, createdBy: actor.userId });
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "jam.extended", entity: "event", entityId: eventId, data: { minutes: input.minutes, from: e.jamEndsAt.toISOString(), to: to.toISOString(), reason: input.reason } });
    return to;
  });
}

// ── Takım panosu ───────────────────────────────────────────

async function teamOf(db: Db, teamId: string) {
  if (!isUuid(teamId)) throw new NotFoundError("Takım bulunamadı.");
  const [t] = await db.select({ id: teams.id, name: teams.name, eventId: teams.eventId, jamEndsAt: events.jamEndsAt })
    .from(teams).innerJoin(events, eq(events.id, teams.eventId)).where(eq(teams.id, teamId));
  if (!t) throw new NotFoundError("Takım bulunamadı.");
  return t;
}

/** Üyelik her istekte veritabanından okunur (AT-12 ile aynı ilke). */
async function isMember(db: Db, teamId: string, userId: string) {
  const [m] = await db.select({ u: teamMembers.userId }).from(teamMembers).where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId)));
  return !!m;
}

async function memberTeam(db: Db, actor: Actor, teamId: string) {
  const t = await teamOf(db, teamId);
  if (!(await isMember(db, t.id, actor.userId))) throw new ForbiddenError("Bu takımın üyesi değilsin.");
  return t;
}

function assertOpen(t: { jamEndsAt: Date | null }, now: Date) {
  if (t.jamEndsAt && now >= t.jamEndsAt) throw new ConflictError("Jam bitti; pano salt okunur.");
}

async function taskOf(db: Db, taskId: string) {
  if (!isUuid(taskId)) throw new NotFoundError("Görev bulunamadı.");
  const [x] = await db.select().from(teamTasks).where(eq(teamTasks.id, taskId));
  if (!x) throw new NotFoundError("Görev bulunamadı.");
  return x;
}

export async function createTask(db: Db, actor: Actor, teamId: string, raw: unknown, now = new Date()) {
  const t = await memberTeam(db, actor, teamId);
  assertOpen(t, now);
  const input = parse(taskInput, raw, "Görev bilgisi eksik.");
  if (input.assigneeId && (!isUuid(input.assigneeId) || !(await isMember(db, t.id, input.assigneeId)))) {
    throw new ValidationError("Atanan kişi bu takımda değil.", { assigneeId: ["Takımdan birini seç."] });
  }
  const [row] = await db.insert(teamTasks).values({ teamId: t.id, eventId: t.eventId, title: input.title, assigneeId: input.assigneeId, createdBy: actor.userId }).returning();
  return row!;
}

export async function setTaskStatus(db: Db, actor: Actor, taskId: string, raw: unknown, now = new Date()) {
  const task = await taskOf(db, taskId);
  const t = await memberTeam(db, actor, task.teamId);
  assertOpen(t, now);
  const status = parse(taskStatusInput, raw, "Geçersiz görev durumu.");
  await db.update(teamTasks).set({ status, updatedAt: now }).where(eq(teamTasks.id, task.id));
  return status;
}

export async function deleteTask(db: Db, actor: Actor, taskId: string, now = new Date()) {
  const task = await taskOf(db, taskId);
  const t = await memberTeam(db, actor, task.teamId);
  assertOpen(t, now);
  await db.delete(teamTasks).where(eq(teamTasks.id, task.id));
}

export async function addDevlog(db: Db, actor: Actor, teamId: string, raw: unknown, now = new Date()) {
  const t = await memberTeam(db, actor, teamId);
  assertOpen(t, now);
  const body = parse(devlogInput, raw, "Devlog geçersiz.");
  const [row] = await db.insert(devlogs).values({ teamId: t.id, eventId: t.eventId, authorId: actor.userId, body, createdAt: now }).returning();
  return row!;
}

export async function openTicket(db: Db, actor: Actor, teamId: string, raw: unknown, now = new Date()) {
  const t = await memberTeam(db, actor, teamId);
  const input = parse(ticketInput, raw, "Talep bilgisi eksik.");
  const [row] = await db.insert(supportTickets).values({ eventId: t.eventId, teamId: t.id, createdBy: actor.userId, subject: input.subject, body: input.body, createdAt: now }).returning();
  return row!;
}

async function ticketOf(db: Db, ticketId: string) {
  if (!isUuid(ticketId)) throw new NotFoundError("Talep bulunamadı.");
  const [x] = await db.select().from(supportTickets).where(eq(supportTickets.id, ticketId));
  if (!x) throw new NotFoundError("Talep bulunamadı.");
  return x;
}

export async function answerTicket(db: Db, actor: Actor, ticketId: string, raw: unknown, now = new Date()) {
  const tk = await ticketOf(db, ticketId);
  if (!can(actor, "jam.support", { eventId: tk.eventId })) throw new ForbiddenError();
  if (tk.status === "closed") throw new ConflictError("Kapatılmış talep yanıtlanamaz.");
  const reply = parse(replyInput, raw, "Yanıt geçersiz.");
  await db.update(supportTickets).set({ reply, status: "answered", repliedBy: actor.userId, repliedAt: now }).where(eq(supportTickets.id, tk.id));
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId: tk.eventId, action: "jam.ticket_answered", entity: "support_ticket", entityId: tk.id });
}

export async function closeTicket(db: Db, actor: Actor, ticketId: string) {
  const tk = await ticketOf(db, ticketId);
  const staff = can(actor, "jam.support", { eventId: tk.eventId });
  if (!staff && !(tk.teamId && (await isMember(db, tk.teamId, actor.userId)))) throw new ForbiddenError();
  if (tk.status === "closed") throw new ConflictError("Talep zaten kapalı.");
  await db.update(supportTickets).set({ status: "closed" }).where(eq(supportTickets.id, tk.id));
}

/** SCR-11 pano: üye ya da organizatör (salt okunur izleme). */
export async function teamBoard(db: Db, actor: Actor, teamId: string, now = new Date()) {
  const t = await teamOf(db, teamId);
  const member = await isMember(db, t.id, actor.userId);
  if (!member && !can(actor, "event.manage", { eventId: t.eventId })) throw new ForbiddenError("Bu takımın üyesi değilsin.");
  const [tasks, logs, tickets] = await Promise.all([
    db.select({ id: teamTasks.id, title: teamTasks.title, status: teamTasks.status, assigneeId: teamTasks.assigneeId, assigneeName: users.fullName, updatedAt: teamTasks.updatedAt })
      .from(teamTasks).leftJoin(users, eq(users.id, teamTasks.assigneeId)).where(eq(teamTasks.teamId, t.id)).orderBy(asc(teamTasks.createdAt)),
    db.select({ id: devlogs.id, body: devlogs.body, createdAt: devlogs.createdAt, authorName: users.fullName })
      .from(devlogs).leftJoin(users, eq(users.id, devlogs.authorId)).where(eq(devlogs.teamId, t.id)).orderBy(desc(devlogs.createdAt)),
    db.select({ id: supportTickets.id, subject: supportTickets.subject, body: supportTickets.body, status: supportTickets.status, reply: supportTickets.reply, repliedAt: supportTickets.repliedAt, createdAt: supportTickets.createdAt })
      .from(supportTickets).where(eq(supportTickets.teamId, t.id)).orderBy(desc(supportTickets.createdAt)),
  ]);
  return { team: { id: t.id, name: t.name, eventId: t.eventId }, member, closed: !!t.jamEndsAt && now >= t.jamEndsAt, tasks, devlogs: logs, tickets };
}

/** /destek: açık talepler üstte. */
export async function listTickets(db: Db, actor: Actor, eventId: string) {
  if (!can(actor, "jam.support", { eventId })) throw new ForbiddenError();
  return db.select({
    id: supportTickets.id, subject: supportTickets.subject, body: supportTickets.body, status: supportTickets.status,
    reply: supportTickets.reply, repliedAt: supportTickets.repliedAt, createdAt: supportTickets.createdAt,
    teamName: teams.name, authorName: users.fullName,
  }).from(supportTickets).leftJoin(teams, eq(teams.id, supportTickets.teamId)).leftJoin(users, eq(users.id, supportTickets.createdBy))
    .where(eq(supportTickets.eventId, eventId))
    .orderBy(sql`CASE ${supportTickets.status} WHEN 'open' THEN 0 WHEN 'answered' THEN 1 ELSE 2 END`, desc(supportTickets.createdAt));
}

export async function openTicketCount(db: Db, actor: Actor, eventId: string) {
  if (!can(actor, "jam.support", { eventId })) throw new ForbiddenError();
  const [r] = await db.select({ n: count() }).from(supportTickets).where(and(eq(supportTickets.eventId, eventId), eq(supportTickets.status, "open")));
  return r?.n ?? 0;
}

/** Organizatör izleme tablosu. Bağlantılı alt sorgu yerine gruplu sorgular (FEAT-06 notu). */
export async function jamMonitor(db: Db, actor: Actor, eventId: string) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const ts = await db.select({ id: teams.id, name: teams.name }).from(teams).where(eq(teams.eventId, eventId)).orderBy(asc(teams.position));
  if (!ts.length) return [];
  const ids = ts.map((t) => t.id);
  const [tk, dl, tc, sizes] = await Promise.all([
    db.select({ teamId: teamTasks.teamId, total: count(), done: sql<number>`count(*) FILTER (WHERE ${teamTasks.status} = 'done')`.mapWith(Number), last: max(teamTasks.updatedAt) })
      .from(teamTasks).where(inArray(teamTasks.teamId, ids)).groupBy(teamTasks.teamId),
    db.select({ teamId: devlogs.teamId, n: count(), last: max(devlogs.createdAt) }).from(devlogs).where(inArray(devlogs.teamId, ids)).groupBy(devlogs.teamId),
    db.select({ teamId: supportTickets.teamId, open: sql<number>`count(*) FILTER (WHERE ${supportTickets.status} = 'open')`.mapWith(Number), last: max(supportTickets.createdAt) })
      .from(supportTickets).where(inArray(supportTickets.teamId, ids)).groupBy(supportTickets.teamId),
    db.select({ teamId: teamMembers.teamId, n: count() }).from(teamMembers).where(inArray(teamMembers.teamId, ids)).groupBy(teamMembers.teamId),
  ]);
  const by = <T extends { teamId: string | null }>(rows: T[]) => new Map(rows.map((r) => [r.teamId, r]));
  const [a, b, c, d] = [by(tk), by(dl), by(tc), by(sizes)];
  return ts.map((t) => {
    const last = [a.get(t.id)?.last, b.get(t.id)?.last, c.get(t.id)?.last].filter((x): x is Date => !!x).sort((x, y) => y.getTime() - x.getTime())[0] ?? null;
    return { teamId: t.id, name: t.name, members: d.get(t.id)?.n ?? 0, tasksTotal: a.get(t.id)?.total ?? 0, tasksDone: a.get(t.id)?.done ?? 0, devlogs: b.get(t.id)?.n ?? 0, openTickets: c.get(t.id)?.open ?? 0, lastActivity: last };
  });
}
