import { and, asc, count, desc, eq, inArray, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { can, type Actor, type Role } from "../auth/can";
import type { Db } from "../db/client";
import {
  announcementReads, announcements, applications, auditLogs, creativeInputs, emailOutbox, emailTemplates, eventRoleAssignments, events, games, reminderSends, teamMembers, teams, users,
} from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { EVENT_TEMPLATE_KEYS, MAIL_TEMPLATES, checkTemplate } from "@/lib/mail-templates";
import { getEventSettings } from "./event-settings";
import { inputsDeadline } from "./creative";
import { announcementInput, templateInput } from "./notifications.schema";
import { parse } from "./validation";

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
type Conn = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];
const fmt = (d: Date) => d.toLocaleString("tr-TR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Istanbul" });

/** Kişinin bu duyuruyu görüp göremeyeceği: etkinlikte hedef rollerden biri (hedef boşsa herhangi bir rol). */
const visibleTo = (userId: string) => sql`EXISTS (SELECT 1 FROM ${eventRoleAssignments} r WHERE r.user_id = ${userId} AND r.event_id = ${announcements.eventId}
  AND (cardinality(${announcements.audience}) = 0 OR r.role = ANY(${announcements.audience})))`;
const published = (now: Date) => and(isNotNull(announcements.publishedAt), lte(announcements.publishedAt, now));

/** Alıcılar: etkinlikte hedef rollerden birine sahip etkin kullanıcılar. */
async function recipients(db: Conn, eventId: string, audience: Role[]) {
  const where = [eq(eventRoleAssignments.eventId, eventId), eq(users.isActive, true)];
  if (audience.length) where.push(inArray(eventRoleAssignments.role, audience));
  return db.selectDistinct({ userId: users.id, email: users.email }).from(eventRoleAssignments).innerJoin(users, eq(users.id, eventRoleAssignments.userId)).where(and(...where));
}

// ── Organizatör (SCR-27) ───────────────────────────────────

export async function saveAnnouncement(db: Db, actor: Actor, eventId: string, raw: unknown, id: string | null = null, now = new Date()) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const input = parse(announcementInput, raw, "Duyuruda düzeltilmesi gereken alanlar var.");
  const publishedAt = input.publishNow ? now : input.publishedAt;
  const values = { title: input.title, body: input.body, audience: input.audience, isPublic: input.isPublic, sendEmail: input.sendEmail, publishedAt, updatedAt: now };
  const saved = await db.transaction(async (tx) => {
    let row: { id: string };
    if (id) {
      if (!isUuid(id)) throw new NotFoundError("Duyuru bulunamadı.");
      const [a] = await tx.select({ id: announcements.id, eventId: announcements.eventId, emailedAt: announcements.emailedAt }).from(announcements).where(eq(announcements.id, id)).for("update");
      if (!a || a.eventId !== eventId) throw new NotFoundError("Duyuru bulunamadı.");
      if (a.emailedAt) throw new ConflictError("E-postası gönderilmiş duyuru değiştirilemez; düzeltme için yeni duyuru yaz.");
      await tx.update(announcements).set(values).where(eq(announcements.id, id));
      row = a;
    } else {
      [row] = await tx.insert(announcements).values({ eventId, createdBy: actor.userId, ...values }).returning({ id: announcements.id }) as [{ id: string }];
    }
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "announcement.saved", entity: "announcement", entityId: row.id,
      data: { audience: input.audience.join(",") || "all", publishedAt: publishedAt?.toISOString() ?? null, sendEmail: input.sendEmail } });
    return row;
  });
  // Yayın anı geldiyse e-posta hemen kuyruğa girer; planlıysa zamanlayıcı gönderir.
  const emailed = input.sendEmail && publishedAt && publishedAt <= now ? await dispatchAnnouncements(db, now, saved.id) : 0;
  return { id: saved.id, state: !publishedAt ? "draft" as const : publishedAt > now ? "scheduled" as const : "published" as const, emailed };
}

export async function deleteAnnouncement(db: Db, actor: Actor, id: string) {
  if (!isUuid(id)) throw new NotFoundError("Duyuru bulunamadı.");
  const [a] = await db.select({ id: announcements.id, eventId: announcements.eventId, emailedAt: announcements.emailedAt, title: announcements.title }).from(announcements).where(eq(announcements.id, id));
  if (!a || !can(actor, "event.manage", { eventId: a.eventId })) throw a ? new ForbiddenError() : new NotFoundError("Duyuru bulunamadı.");
  if (a.emailedAt) throw new ConflictError("E-postası gönderilmiş duyuru silinemez.");
  await db.transaction(async (tx) => {
    await tx.delete(announcements).where(eq(announcements.id, a.id));
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId: a.eventId, action: "announcement.deleted", entity: "announcement", entityId: a.id, data: { title: a.title } });
  });
}

/** Liste: durum, okunma ve alıcı sayısı. */
export async function listAnnouncementsAdmin(db: Db, actor: Actor, eventId: string, now = new Date()) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const rows = await db.select().from(announcements).where(eq(announcements.eventId, eventId)).orderBy(sql`${announcements.publishedAt} DESC NULLS FIRST`, desc(announcements.createdAt));
  const reads = rows.length ? await db.select({ id: announcementReads.announcementId, n: count() }).from(announcementReads).where(inArray(announcementReads.announcementId, rows.map((r) => r.id))).groupBy(announcementReads.announcementId) : [];
  const readMap = new Map(reads.map((r) => [r.id, r.n]));
  const cache = new Map<string, number>();
  const out = [];
  for (const r of rows) {
    const key = [...r.audience].sort().join(",");
    if (!cache.has(key)) cache.set(key, (await recipients(db, eventId, r.audience)).length);
    out.push({ ...r, state: !r.publishedAt ? "draft" as const : r.publishedAt > now ? "scheduled" as const : "published" as const, reads: readMap.get(r.id) ?? 0, recipients: cache.get(key)! });
  }
  return out;
}

export async function getAnnouncementForEdit(db: Db, actor: Actor, id: string) {
  if (!isUuid(id)) throw new NotFoundError("Duyuru bulunamadı.");
  const [a] = await db.select().from(announcements).where(eq(announcements.id, id));
  if (!a || !can(actor, "event.manage", { eventId: a.eventId })) throw new NotFoundError("Duyuru bulunamadı.");
  return a;
}

// ── Kullanıcı (HUD zili, /bildirimler) ─────────────────────

export async function myNotifications(db: Db, actor: Actor, now = new Date(), limit = 50) {
  return db.select({
    id: announcements.id, title: announcements.title, body: announcements.body, publishedAt: announcements.publishedAt, eventId: announcements.eventId, eventName: events.name,
    readAt: announcementReads.readAt,
  }).from(announcements).innerJoin(events, eq(events.id, announcements.eventId))
    .leftJoin(announcementReads, and(eq(announcementReads.announcementId, announcements.id), eq(announcementReads.userId, actor.userId)))
    .where(and(published(now), visibleTo(actor.userId))).orderBy(desc(announcements.publishedAt)).limit(limit);
}

export async function unreadCount(db: Db, actor: Actor, now = new Date()) {
  const [r] = await db.select({ n: count() }).from(announcements)
    .where(and(published(now), visibleTo(actor.userId), sql`NOT EXISTS (SELECT 1 FROM ${announcementReads} x WHERE x.announcement_id = ${announcements.id} AND x.user_id = ${actor.userId})`));
  return r?.n ?? 0;
}

export async function markRead(db: Db, actor: Actor, id: string, now = new Date()) {
  if (!isUuid(id)) throw new NotFoundError("Duyuru bulunamadı.");
  const [a] = await db.select({ id: announcements.id }).from(announcements).where(and(eq(announcements.id, id), published(now), visibleTo(actor.userId)));
  if (!a) throw new NotFoundError("Duyuru bulunamadı.");
  await db.insert(announcementReads).values({ announcementId: a.id, userId: actor.userId, readAt: now }).onConflictDoNothing();
}

export async function markAllRead(db: Db, actor: Actor, now = new Date()) {
  const ids = (await myNotifications(db, actor, now, 500)).filter((n) => !n.readAt).map((n) => n.id);
  if (ids.length) await db.insert(announcementReads).values(ids.map((announcementId) => ({ announcementId, userId: actor.userId, readAt: now }))).onConflictDoNothing();
  return ids.length;
}

// ── Zamanlayıcı ────────────────────────────────────────────

/** Yayın anı gelmiş, e-postası açık ve henüz gönderilmemiş duyuruları kuyruğa yazar. Her duyuru bir kez. */
export async function dispatchAnnouncements(db: Db, now = new Date(), onlyId?: string) {
  const due = await db.select({ id: announcements.id }).from(announcements)
    .where(and(eq(announcements.sendEmail, true), isNull(announcements.emailedAt), published(now), onlyId ? eq(announcements.id, onlyId) : undefined));
  let total = 0;
  for (const d of due) {
    total += await db.transaction(async (tx) => {
      const [a] = await tx.update(announcements).set({ emailedAt: now }).where(and(eq(announcements.id, d.id), isNull(announcements.emailedAt))).returning();
      if (!a) return 0;
      const [e] = await tx.select({ name: events.name }).from(events).where(eq(events.id, a.eventId));
      const to = await recipients(tx, a.eventId, a.audience);
      const payload = { event: e?.name ?? "", title: a.title, body: a.body, link: "/bildirimler" };
      if (to.length) await tx.insert(emailOutbox).values(to.map((r) => ({ toAddress: r.email, template: "announcement", payload, eventId: a.eventId, runAt: now })));
      await tx.insert(auditLogs).values({ actorId: null, eventId: a.eventId, action: "announcement.emailed", entity: "announcement", entityId: a.id, data: { recipients: to.length } });
      return to.length;
    });
  }
  return total;
}

type Candidate = { userId: string; email: string; name: string; deadline: Date; extra?: Record<string, string> };

/** Son tarih hatırlatmaları (FR-14.2): pencere `son tarih - saat <= şimdi < son tarih`; kişi ve son tarih başına bir kez. */
export async function sendReminders(db: Db, now = new Date()) {
  const evs = await db.select({ id: events.id, name: events.name, themeRevealAt: events.themeRevealAt, inputsCloseAt: events.inputsCloseAt, inputsDrawnAt: events.inputsDrawnAt, jamEndsAt: events.jamEndsAt })
    .from(events).where(eq(events.status, "published"));
  const out = { confirm: 0, inputs: 0, submission: 0 };
  for (const e of evs) {
    const st = await getEventSettings(db, e.id);
    const win = (d: Date | null, h: number) => !!d && h > 0 && d > now && d.getTime() - h * 3600_000 <= now.getTime();
    const batches: [keyof typeof out, string, string, Candidate[]][] = [];

    if (st.reminders.confirmHours > 0) {
      const rows = await db.select({ userId: users.id, email: users.email, name: applications.fullName, deadline: applications.confirmDeadline })
        .from(applications).innerJoin(users, eq(users.id, applications.userId))
        .where(and(eq(applications.eventId, e.id), eq(applications.status, "accepted"), isNotNull(applications.confirmDeadline)));
      batches.push(["confirm", "reminder_confirm", "/lobi", rows.filter((r) => win(r.deadline, st.reminders.confirmHours)).map((r) => ({ ...r, deadline: r.deadline! }))]);
    }

    const inDeadline = inputsDeadline(e);
    if (!e.inputsDrawnAt && win(inDeadline, st.reminders.inputsHours)) {
      const c = st.creativeInputs;
      const limit = { concept: c.concepts, color: c.colors, sentence: c.sentences };
      const required = c.concepts + c.colors + c.sentences;
      const parts = await db.selectDistinct({ userId: users.id, email: users.email, name: users.fullName }).from(eventRoleAssignments).innerJoin(users, eq(users.id, eventRoleAssignments.userId))
        .where(and(eq(eventRoleAssignments.eventId, e.id), eq(eventRoleAssignments.role, "participant"), eq(users.isActive, true)));
      const ins = await db.select({ userId: creativeInputs.userId, kind: creativeInputs.kind, slot: creativeInputs.slot }).from(creativeInputs)
        .where(and(eq(creativeInputs.eventId, e.id), isNull(creativeInputs.hiddenAt)));
      const have = new Map<string, number>();
      for (const i of ins) if (i.slot < limit[i.kind]) have.set(i.userId, (have.get(i.userId) ?? 0) + 1);
      if (required > 0) batches.push(["inputs", "reminder_inputs", "/girdiler", parts.filter((p) => (have.get(p.userId) ?? 0) < required).map((p) => ({ ...p, deadline: inDeadline! }))]);
    }

    if (win(e.jamEndsAt, st.reminders.submissionHours)) {
      const rows = await db.select({ userId: users.id, email: users.email, name: users.fullName, team: teams.name, status: games.status })
        .from(teamMembers).innerJoin(teams, eq(teams.id, teamMembers.teamId)).innerJoin(users, eq(users.id, teamMembers.userId))
        .leftJoin(games, eq(games.teamId, teams.id))
        .where(and(eq(teamMembers.eventId, e.id), eq(users.isActive, true)));
      batches.push(["submission", "reminder_submission", "/takim/oyun", rows.filter((r) => !r.status || r.status === "draft").map((r) => ({ userId: r.userId, email: r.email, name: r.name, deadline: e.jamEndsAt!, extra: { team: r.team } }))]);
    }

    for (const [kind, template, link, list] of batches) {
      for (const c of list) {
        const sent = await db.transaction(async (tx) => {
          const [ok] = await tx.insert(reminderSends).values({ eventId: e.id, kind, userId: c.userId, deadlineAt: c.deadline, sentAt: now }).onConflictDoNothing().returning({ k: reminderSends.kind });
          if (!ok) return 0;
          await tx.insert(emailOutbox).values({ toAddress: c.email, template, payload: { name: c.name, event: e.name, deadline: fmt(c.deadline), link, ...c.extra }, eventId: e.id, runAt: now });
          return 1;
        });
        out[kind] += sent;
      }
    }
  }
  return out;
}

// ── E-posta şablonları (FR-14.2) ───────────────────────────

export async function listTemplates(db: Db, actor: Actor, eventId: string) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const rows = await db.select().from(emailTemplates).where(eq(emailTemplates.eventId, eventId)).orderBy(asc(emailTemplates.key));
  return EVENT_TEMPLATE_KEYS.map((key) => {
    const o = rows.find((r) => r.key === key);
    const d = MAIL_TEMPLATES[key]!;
    return { key, label: d.label, help: d.help, fields: d.fields, required: d.required, sample: d.sample, custom: !!o, subject: o?.subject ?? d.subject, body: o?.body ?? d.body, defaults: { subject: d.subject, body: d.body }, updatedAt: o?.updatedAt ?? null };
  });
}

export async function saveTemplate(db: Db, actor: Actor, eventId: string, key: string, raw: unknown, now = new Date()) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  if (!EVENT_TEMPLATE_KEYS.includes(key)) throw new NotFoundError("Şablon bulunamadı.");
  const input = parse(templateInput, raw, "Şablonda düzeltilmesi gereken alanlar var.");
  const errs = checkTemplate(key, input.subject, input.body);
  if (Object.keys(errs).length) throw new ValidationError("Şablonda düzeltilmesi gereken alanlar var.", errs);
  await db.transaction(async (tx) => {
    await tx.insert(emailTemplates).values({ eventId, key, subject: input.subject, body: input.body, updatedBy: actor.userId, updatedAt: now })
      .onConflictDoUpdate({ target: [emailTemplates.eventId, emailTemplates.key], set: { subject: input.subject, body: input.body, updatedBy: actor.userId, updatedAt: now } });
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "mail_template.saved", entity: "email_template", entityId: null, data: { key } });
  });
}

export async function resetTemplate(db: Db, actor: Actor, eventId: string, key: string) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  if (!EVENT_TEMPLATE_KEYS.includes(key)) throw new NotFoundError("Şablon bulunamadı.");
  await db.transaction(async (tx) => {
    await tx.delete(emailTemplates).where(and(eq(emailTemplates.eventId, eventId), eq(emailTemplates.key, key)));
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "mail_template.reset", entity: "email_template", entityId: null, data: { key } });
  });
}
