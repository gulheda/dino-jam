import { and, asc, count, desc, eq, inArray, isNotNull, lte, max, sql } from "drizzle-orm";
import { can, type Actor } from "../auth/can";
import { tokenHash } from "../auth/tokens";
import type { Db } from "../db/client";
import { applications, auditLogs, emailOutbox, eventRoleAssignments, events, participantSkills, users } from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { CATEGORY_LABEL, type ApplicationCategory } from "./application.schema";
import { issueOneTimeToken } from "./auth";
import { renderOutbox } from "./mail";
import { getEventSettings } from "./event-settings";
import { buildShortlist } from "./review";
import { eventColumns, type EventRow } from "./event-columns";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type Decision = "accept" | "waitlist" | "reject";
export type MailMessage = { to: string; template: string; payload: Record<string, string>; subject?: string; text?: string };
export interface MailTransport { send(m: MailMessage): Promise<void> }

/** Geliştirme taşıyıcısı: gönderilmiş sayar, içerik /dev/posta'da görünür. SMTP adaptörü FEAT-22. */
export const devTransport: MailTransport = { send: async () => undefined };

const FILLED = ["accepted", "confirmed"] as const;
const OPEN = ["submitted", "under_review", "waitlisted"] as const;
const ACTIVATION_TTL_MS = 14 * 86400_000;
const MAX_ATTEMPTS = 5;
const BACKOFF_MIN = [1, 5, 15, 60];
const LEASE_MS = 5 * 60_000;
const DAY = 86400_000;
const fmtDate = (d: Date) => d.toLocaleString("tr-TR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Istanbul" });

/** Etkinlik satırını kilitler: kontenjan sayımı ve yazımı bu kilit altında yapılır (AT-02). */
async function lockEvent(tx: Tx, eventId: string) {
  const [ev] = await tx.select(eventColumns).from(events).where(eq(events.id, eventId)).for("update");
  if (!ev) throw new NotFoundError("Etkinlik bulunamadı.");
  if (ev.status === "archived") throw new ConflictError("Arşivlenmiş etkinlikte karar verilemez.");
  return ev;
}

async function filledCount(tx: Tx, eventId: string) {
  const [r] = await tx.select({ n: count() }).from(applications)
    .where(and(eq(applications.eventId, eventId), inArray(applications.status, [...FILLED])));
  return r?.n ?? 0;
}

async function categoryFilled(tx: Tx, eventId: string, category: ApplicationCategory) {
  const [r] = await tx.select({ n: count() }).from(applications)
    .where(and(eq(applications.eventId, eventId), eq(applications.category, category), inArray(applications.status, [...FILLED])));
  return r?.n ?? 0;
}

const categoryQuota = (ev: EventRow, c: ApplicationCategory) =>
  ev.programmerQuota === null || ev.designerQuota === null ? null : c === "programmer" ? ev.programmerQuota : ev.designerQuota;

/** Kategoride yer var mı (kategori kontenjanı tanımlı değilse yalnızca toplam sayılır). */
async function hasRoom(tx: Tx, ev: EventRow, category: ApplicationCategory) {
  if (await filledCount(tx, ev.id) >= ev.quota) return false;
  const cq = categoryQuota(ev, category);
  return cq === null || await categoryFilled(tx, ev.id, category) < cq;
}

/** Yalnızca BAÜN öğrencisi (ödev 03): e-posta bağlantısı açılmış ve organizatör transkriptle öğrenciliği onaylamış olmalı. */
const isVerified = (app: typeof applications.$inferSelect) => !!app.emailVerifiedAt && !!app.studentVerifiedAt;

/** Kabul: hesap + katılımcı rolü + takım becerisi + (gerekirse) aktivasyon + e-posta. Kilit altında çağrılır. */
async function acceptLocked(tx: Tx, ev: EventRow, app: typeof applications.$inferSelect, actorId: string | null, now: Date, invited: boolean) {
  if (!app.emailVerifiedAt) throw new ConflictError("Adayın e-posta adresi doğrulanmadı: başvuru e-postasındaki bağlantıyı açmamış.");
  if (!app.studentVerifiedAt) throw new ConflictError("Öğrencilik onaylanmadı: önce transkripti inceleyip öğrenciliği onayla.");
  if (await filledCount(tx, ev.id) >= ev.quota) throw new ConflictError("Kontenjan dolu; önce bir yer boşalmalı.");
  const cq = categoryQuota(ev, app.category);
  if (cq !== null && await categoryFilled(tx, ev.id, app.category) >= cq) throw new ConflictError(`${CATEGORY_LABEL[app.category]} kontenjanı dolu.`);
  const { confirmationDays } = (await getEventSettings(tx as unknown as Db, ev.id)).selection;
  const deadline = new Date(now.getTime() + confirmationDays * DAY);
  const email = app.email.trim().toLowerCase();
  let [user] = await tx.select().from(users).where(eq(users.email, email));
  if (!user) [user] = await tx.insert(users).values({ email, fullName: app.fullName, mustChangePassword: true }).returning();
  await tx.insert(eventRoleAssignments).values({ userId: user!.id, eventId: ev.id, role: "participant" }).onConflictDoNothing();
  // Takım dağılımı başvurudaki kategoriden (ödev 10); katılımcı sonradan değiştirebilir.
  await tx.insert(participantSkills).values({ eventId: ev.id, userId: user!.id, skill: app.category === "designer" ? "designer" : "developer" }).onConflictDoNothing();
  const [done] = await tx.update(applications).set({ status: "accepted", userId: user!.id, decidedAt: now, confirmDeadline: deadline, respondedAt: null, waitlistRank: null })
    .where(and(eq(applications.id, app.id), inArray(applications.status, [...OPEN]))).returning({ id: applications.id });
  if (!done) throw new ConflictError("Bu başvuru için karar zaten verilmiş.");
  const payload: Record<string, string> = { name: app.fullName, event: ev.name, deadline: fmtDate(deadline) };
  if (!user!.passwordHash) payload.activation = `/aktivasyon?t=${await issueOneTimeToken(tx, user!.id, "activation", ACTIVATION_TTL_MS, now)}`;
  await tx.insert(emailOutbox).values({ toAddress: app.email, template: invited ? "waitlist_invited" : "application_accepted", payload, eventId: ev.id, applicationId: app.id, runAt: now });
  await tx.insert(auditLogs).values({ actorId, eventId: ev.id, action: invited ? "application.waitlist_invited" : "application.accepted", entity: "application", entityId: app.id });
}

/** Boşalan yerlere sıradaki yedekleri davet eder (FR-05.4). Kilit altında çağrılır. */
async function inviteNext(tx: Tx, ev: EventRow, now: Date) {
  let invited = 0;
  // Sıradaki doğrulanmış yedek; kategori kontenjanı doluysa o kategoridekiler atlanır.
  const waiting = await tx.select().from(applications)
    .where(and(eq(applications.eventId, ev.id), eq(applications.status, "waitlisted")))
    .orderBy(sql`${applications.waitlistRank} ASC NULLS LAST`, asc(applications.createdAt));
  for (const next of waiting) {
    if (await filledCount(tx, ev.id) >= ev.quota) break;
    if (!isVerified(next) || !await hasRoom(tx, ev, next.category)) continue;
    await acceptLocked(tx, ev, next, null, now, true);
    invited++;
  }
  return invited;
}

async function decideLocked(tx: Tx, ev: EventRow, app: typeof applications.$inferSelect, actorId: string, decision: Decision, now: Date, reason: string | null = null) {
  if (!(OPEN as readonly string[]).includes(app.status)) throw new ConflictError("Bu başvuru için karar zaten verilmiş.");
  if (decision === "accept") {
    await acceptLocked(tx, ev, app, actorId, now, false);
    if (reason) await tx.insert(auditLogs).values({ actorId, eventId: ev.id, action: "application.manual_decision", entity: "application", entityId: app.id, data: { decision, reason } });
    return;
  }
  if (reason) await tx.insert(auditLogs).values({ actorId, eventId: ev.id, action: "application.manual_decision", entity: "application", entityId: app.id, data: { decision, reason } });
  if (decision === "waitlist") {
    if (app.status === "waitlisted") return;
    const [r] = await tx.select({ m: max(applications.waitlistRank) }).from(applications).where(eq(applications.eventId, ev.id));
    await tx.update(applications).set({ status: "waitlisted", decidedAt: now, waitlistRank: (r?.m ?? 0) + 1 }).where(eq(applications.id, app.id));
    await tx.insert(auditLogs).values({ actorId, eventId: ev.id, action: "application.waitlisted", entity: "application", entityId: app.id });
    return;
  }
  await tx.update(applications).set({ status: "rejected", decidedAt: now, waitlistRank: null }).where(eq(applications.id, app.id));
  await tx.insert(emailOutbox).values({ toAddress: app.email, template: "application_rejected", payload: { name: app.fullName, event: ev.name }, eventId: ev.id, applicationId: app.id, runAt: now });
  await tx.insert(auditLogs).values({ actorId, eventId: ev.id, action: "application.rejected", entity: "application", entityId: app.id });
}

/**
 * Tek başvuru için gerekçeli manuel kabul / yedek / ret (FR-05.1, ödev 04 "gerekçeli manuel seçim").
 * Gerekçe denetim kaydına yazılır; sıralamayı toplu uygulamak için applyShortlist.
 */
export async function decide(db: Db, actor: Actor, appId: string, decision: Decision, now = new Date(), rawReason?: string | null) {
  const [pre] = await db.select({ eventId: applications.eventId }).from(applications).where(eq(applications.id, appId));
  if (!pre) throw new NotFoundError("Başvuru bulunamadı.");
  if (!can(actor, "application.decide", { eventId: pre.eventId })) throw new ForbiddenError();
  const reason = (rawReason ?? "").trim();
  if (reason.length < 5) throw new ValidationError("Kararın gerekçesini yaz.", { reason: ["En az 5 karakterlik bir gerekçe yaz."] });
  if (reason.length > 500) throw new ValidationError("Kararın gerekçesini yaz.", { reason: ["En çok 500 karakter."] });
  return db.transaction(async (tx) => {
    const ev = await lockEvent(tx, pre.eventId);
    const [app] = await tx.select().from(applications).where(eq(applications.id, appId));
    await decideLocked(tx, ev, app!, actor.userId, decision, now, reason);
    const [after] = await tx.select({ status: applications.status }).from(applications).where(eq(applications.id, appId));
    return after!;
  });
}

/** SCR-22 sıralamasını uygular: boş yer kadar asil kabul, kalanlar sırayla yedek. Puansız adaylara dokunmaz. */
export async function applyShortlist(db: Db, actor: Actor, eventId: string, now = new Date()) {
  if (!can(actor, "application.decide", { eventId })) throw new ForbiddenError();
  const list = await buildShortlist(db, actor, eventId);
  return db.transaction(async (tx) => {
    const ev = await lockEvent(tx, eventId);
    const [w] = await tx.select({ n: count() }).from(applications).where(and(eq(applications.eventId, eventId), eq(applications.status, "waitlisted")));
    let room = list.waitlistSize - (w?.n ?? 0);
    const out = { accepted: 0, waitlisted: 0 };
    const primary = new Set(list.primary.map((c) => c.id));
    for (const c of [...list.primary, ...list.waitlist]) {
      const [app] = await tx.select().from(applications).where(eq(applications.id, c.id));
      if (!app || !(OPEN as readonly string[]).includes(app.status) || app.status === "waitlisted" || !isVerified(app)) continue;
      if (primary.has(app.id) && await hasRoom(tx, ev, app.category)) { await decideLocked(tx, ev, app, actor.userId, "accept", now); out.accepted++; }
      else if (room > 0) { await decideLocked(tx, ev, app, actor.userId, "waitlist", now); room--; out.waitlisted++; }
    }
    if (out.accepted + out.waitlisted > 0) await tx.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "application.shortlist_applied", entity: "event", entityId: eventId, data: out });
    return out;
  });
}

/** Lobi'den katılım yanıtı (FR-05.4). Süre dolmuşsa ya da yanıt verilmişse 409; "hayır" sıradaki yedeği davet eder. */
export async function respondToInvitation(db: Db, token: string | null | undefined, answer: "yes" | "no", now = new Date()) {
  const [pre] = token ? await db.select().from(applications).where(eq(applications.trackingTokenHash, tokenHash(token))) : [];
  if (!pre) throw new NotFoundError("Başvuru bulunamadı.");
  return db.transaction(async (tx) => {
    const ev = await lockEvent(tx, pre.eventId);
    const status = answer === "yes" ? "confirmed" as const : "declined" as const;
    const [done] = await tx.update(applications).set({ status, respondedAt: now })
      .where(and(eq(applications.id, pre.id), eq(applications.status, "accepted"), sql`${applications.confirmDeadline} > ${now.toISOString()}::timestamptz`))
      .returning({ id: applications.id });
    if (!done) throw new ConflictError(pre.status === "accepted" ? "Onay süresi doldu." : "Bu davet zaten yanıtlandı.");
    await tx.insert(auditLogs).values({ actorId: pre.userId, eventId: ev.id, action: `application.${status}`, entity: "application", entityId: pre.id });
    if (status === "declined") await inviteNext(tx, ev, now);
    return { status };
  });
}

/** Süresi geçen davetleri düşürür, yerlerine yedek davet eder. Döndürdüğü: düşen davet sayısı. */
export async function expireInvitations(db: Db, now = new Date()) {
  const due = await db.select({ id: applications.id, eventId: applications.eventId }).from(applications)
    .where(and(eq(applications.status, "accepted"), isNotNull(applications.confirmDeadline), lte(applications.confirmDeadline, now)));
  let n = 0;
  for (const d of due) {
    n += await db.transaction(async (tx) => {
      const ev = await tx.select(eventColumns).from(events).where(eq(events.id, d.eventId)).for("update").then((r) => r[0]!);
      const [done] = await tx.update(applications).set({ status: "declined" })
        .where(and(eq(applications.id, d.id), eq(applications.status, "accepted"), lte(applications.confirmDeadline, now))).returning({ id: applications.id });
      if (!done) return 0;
      await tx.insert(auditLogs).values({ actorId: null, eventId: ev.id, action: "application.expired", entity: "application", entityId: d.id });
      if (ev.status !== "archived") await inviteNext(tx, ev, now);
      return 1;
    });
  }
  return n;
}

/**
 * Outbox teslimi (FR-05.3). Her e-posta önce kiralanır; hata kabul kaydına asla dokunmaz (AT-04),
 * deneme sayısına göre 1, 5, 15, 60 dk sonra yeniden denenir; 5. denemede "failed".
 */
export async function deliverOutbox(db: Db, { transport, now = new Date(), limit = 20 }: { transport: MailTransport; now?: Date; limit?: number }) {
  const due = await db.select().from(emailOutbox).where(and(eq(emailOutbox.status, "pending"), lte(emailOutbox.runAt, now)))
    .orderBy(asc(emailOutbox.runAt)).limit(limit);
  const out = { sent: 0, retried: 0, failed: 0 };
  for (const m of due) {
    const [claimed] = await db.update(emailOutbox).set({ runAt: new Date(now.getTime() + LEASE_MS) })
      .where(and(eq(emailOutbox.id, m.id), eq(emailOutbox.status, "pending"), eq(emailOutbox.runAt, m.runAt))).returning({ id: emailOutbox.id });
    if (!claimed) continue;
    try {
      const { subject, text } = await renderOutbox(db, m);
      await transport.send({ to: m.toAddress, template: m.template, payload: m.payload, subject, text });
      await db.update(emailOutbox).set({ status: "sent", sentAt: now, attempts: m.attempts + 1, lastError: null }).where(eq(emailOutbox.id, m.id));
      out.sent++;
    } catch (err) {
      const attempts = m.attempts + 1;
      const lastError = (err instanceof Error ? err.message : String(err)).slice(0, 300);
      if (attempts >= MAX_ATTEMPTS) {
        await db.update(emailOutbox).set({ status: "failed", attempts, lastError }).where(eq(emailOutbox.id, m.id));
        out.failed++;
      } else {
        const wait = BACKOFF_MIN[Math.min(attempts - 1, BACKOFF_MIN.length - 1)]! * 60_000;
        await db.update(emailOutbox).set({ attempts, lastError, runAt: new Date(now.getTime() + wait) }).where(eq(emailOutbox.id, m.id));
        out.retried++;
      }
    }
  }
  return out;
}

/** Başarısız e-postayı organizatör yeniden sıraya alır (SCR-23). */
export async function retryEmail(db: Db, actor: Actor, outboxId: string, now = new Date()) {
  if (!/^[0-9a-f-]{36}$/i.test(outboxId)) throw new NotFoundError("E-posta bulunamadı.");
  const [m] = await db.select().from(emailOutbox).where(eq(emailOutbox.id, outboxId));
  if (!m?.eventId) throw new NotFoundError("E-posta bulunamadı.");
  if (!can(actor, "application.decide", { eventId: m.eventId })) throw new ForbiddenError();
  if (m.status !== "failed") throw new ConflictError("Yalnızca gönderilemeyen e-posta yeniden denenebilir.");
  await db.update(emailOutbox).set({ status: "pending", attempts: 0, runAt: now }).where(eq(emailOutbox.id, m.id));
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId: m.eventId, action: "email.retried", entity: "email", entityId: m.id });
}

/** SCR-23: doluluk ve kararlı başvurular; her biri için son e-postanın durumu. Öğrenci no / e-posta yok. */
export async function listAdmissions(db: Db, actor: Actor, eventId: string) {
  if (!can(actor, "application.read", { eventId })) throw new ForbiddenError();
  const [ev] = await db.select(eventColumns).from(events).where(eq(events.id, eventId));
  if (!ev) throw new NotFoundError("Etkinlik bulunamadı.");
  const rows = await db.select({
    id: applications.id, fullName: applications.fullName, department: applications.department, classYear: applications.classYear,
    status: applications.status, decidedAt: applications.decidedAt, confirmDeadline: applications.confirmDeadline,
    respondedAt: applications.respondedAt, waitlistRank: applications.waitlistRank,
  }).from(applications).where(and(eq(applications.eventId, eventId), isNotNull(applications.decidedAt)))
    .orderBy(sql`CASE ${applications.status} WHEN 'accepted' THEN 0 WHEN 'confirmed' THEN 1 WHEN 'waitlisted' THEN 2 WHEN 'declined' THEN 3 ELSE 4 END`,
      sql`${applications.waitlistRank} ASC NULLS LAST`, asc(applications.fullName));
  const mails = rows.length ? await db.select({ id: emailOutbox.id, applicationId: emailOutbox.applicationId, status: emailOutbox.status, template: emailOutbox.template, attempts: emailOutbox.attempts, lastError: emailOutbox.lastError })
    .from(emailOutbox).where(inArray(emailOutbox.applicationId, rows.map((r) => r.id))).orderBy(desc(emailOutbox.createdAt)) : [];
  const last = new Map<string, (typeof mails)[number]>();
  for (const m of mails) if (m.applicationId && !last.has(m.applicationId)) last.set(m.applicationId, m);
  const by = (s: string) => rows.filter((r) => r.status === s).length;
  const filled = by("accepted") + by("confirmed");
  return {
    counts: { quota: ev.quota, accepted: by("accepted"), confirmed: by("confirmed"), filled, free: Math.max(0, ev.quota - filled), waitlisted: by("waitlisted"), declined: by("declined"), rejected: by("rejected") },
    rows: rows.map((r) => ({ ...r, email: last.get(r.id) ?? null })),
    archived: ev.status === "archived",
  };
}
