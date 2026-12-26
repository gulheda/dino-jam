import { and, asc, desc, eq, inArray, isNotNull, lte, max } from "drizzle-orm";
import type { Actor } from "../auth/can";
import { can } from "../auth/can";
import type { Db } from "../db/client";
import { announcements, auditLogs, eventFaqs, eventStages, eventThemes, events, sessionInstructors, trainingSessions, users } from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors";
import { publicSponsors } from "./budget";
import { DEFAULT_SETTINGS, getEventSettings } from "./event-settings";
import { eventStaff } from "./profile";
import { validateThemeTokens } from "./theme.schema";

/** Vitrine açık etkinlik alanları. Jam teması burada bilerek yok (AT-11). */
const publicEventColumns = {
  id: events.id, slug: events.slug, name: events.name, year: events.year, status: events.status,
  tagline: events.tagline, quota: events.quota, applicationOpensAt: events.applicationOpensAt,
  applicationClosesAt: events.applicationClosesAt, jamStartsAt: events.jamStartsAt,
  themeRevealAt: events.themeRevealAt, currentThemeId: events.currentThemeId,
  location: events.location, contactEmail: events.contactEmail, rules: events.rules,
};

export type PublicEvent = Awaited<ReturnType<typeof getLandingData>>["event"];

/** Açılış sayfası (SCR-01) verisi: öne çıkan etkinlik, bölümler, duyurular, sıradaki tarih. */
/**
 * SCR-01 verisi: yayındaki en yeni etkinlik. `preview` verilirse (ödev 02 "yayın ön izlemesi") etkinliği yönetebilen
 * kişi taslak dahil herhangi bir etkinliğin vitrinini görür; yetkisi yoksa 403.
 */
export async function getLandingData(db: Db, now = new Date(), preview?: { eventId: string; actor: Actor | null }) {
  if (preview && !(preview.actor && can(preview.actor, "event.manage", { eventId: preview.eventId }))) throw new ForbiddenError();
  const [event] = preview
    ? (/^[0-9a-f-]{36}$/i.test(preview.eventId) ? await db.select(publicEventColumns).from(events).where(eq(events.id, preview.eventId)) : [])
    : await db.select(publicEventColumns).from(events).where(eq(events.status, "published")).orderBy(desc(events.year)).limit(1);
  if (preview && !event) throw new NotFoundError("Etkinlik bulunamadı.");
  if (!event) return { event: null, stages: [], program: [], news: [], theme: null, nextMilestone: null, archived: [], faqs: [], sponsors: [], staff: [], visibility: DEFAULT_SETTINGS.visibility, preview: false };

  const [stages, program, news, theme, archived, faqs, sponsors, staff, settings] = await Promise.all([
    db.select().from(eventStages).where(eq(eventStages.eventId, event.id)).orderBy(asc(eventStages.position)),
    publicProgram(db, event.id),
    db.select({ id: announcements.id, title: announcements.title, publishedAt: announcements.publishedAt })
      .from(announcements)
      .where(and(eq(announcements.eventId, event.id), eq(announcements.isPublic, true), isNotNull(announcements.publishedAt), lte(announcements.publishedAt, now)))
      .orderBy(desc(announcements.publishedAt)).limit(6),
    event.currentThemeId ? getThemeById(db, event.currentThemeId) : Promise.resolve(null),
    db.select({ slug: events.slug, name: events.name, year: events.year }).from(events)
      .where(eq(events.status, "archived")).orderBy(desc(events.year)),
    db.select({ question: eventFaqs.question, answer: eventFaqs.answer }).from(eventFaqs)
      .where(eq(eventFaqs.eventId, event.id)).orderBy(asc(eventFaqs.position)),
    publicSponsors(db, event.id),
    eventStaff(db, event.id),
    getEventSettings(db, event.id),
  ]);
  const visibility = settings.visibility;

  const candidates = [
    { label: "Başvurular açılıyor", at: event.applicationOpensAt },
    { label: "Başvurular kapanıyor", at: event.applicationClosesAt },
    { label: "Tema açıklanıyor", at: event.themeRevealAt },
  ].filter((c): c is { label: string; at: Date } => !!c.at && c.at > now)
    .sort((a, b) => a.at.getTime() - b.at.getTime());

  // Görünürlük ayarı kapalı bölümlerin verisi hiç dönmez.
  return {
    event: { ...event, rules: visibility.showRules ? event.rules : null },
    stages, program, news, theme, archived,
    faqs: visibility.showFaq ? faqs : [], sponsors: visibility.showSponsors ? sponsors : [], staff: visibility.showTeam ? staff : [],
    visibility, preview: !!preview, nextMilestone: candidates[0] ?? null,
  };
}

/** Vitrindeki eğitim takvimi: oturum başlığı, zamanı, yeri; eğitmen adı yalnızca profili herkese açık olanlar için. */
async function publicProgram(db: Db, eventId: string) {
  const rows = await db.select({ id: trainingSessions.id, title: trainingSessions.title, description: trainingSessions.description,
    startsAt: trainingSessions.startsAt, endsAt: trainingSessions.endsAt, location: trainingSessions.location })
    .from(trainingSessions).where(eq(trainingSessions.eventId, eventId)).orderBy(asc(trainingSessions.startsAt), asc(trainingSessions.title));
  const ins = rows.length ? await db.select({ sessionId: sessionInstructors.sessionId, fullName: users.fullName })
    .from(sessionInstructors).innerJoin(users, eq(users.id, sessionInstructors.userId))
    .where(and(inArray(sessionInstructors.sessionId, rows.map((r) => r.id)), eq(users.publicProfile, true), eq(users.isActive, true))) : [];
  return rows.map(({ id, ...r }) => ({ ...r, instructors: ins.filter((i) => i.sessionId === id).map((i) => i.fullName) }));
}

export async function getThemeById(db: Db, themeId: string) {
  const [row] = await db.select().from(eventThemes).where(eq(eventThemes.id, themeId));
  return row ?? null;
}

/**
 * Yeni tema sürümü yayımlar. Eski sürümler değiştirilmez; yalnızca bu etkinliğin
 * currentThemeId'si yeni sürüme taşınır. Başka etkinlikler etkilenmez (AT-20).
 */
export async function publishThemeVersion(db: Db, actor: Actor, eventId: string, tokens: Record<string, unknown>) {
  if (!can(actor, "event.theme.publish", { eventId })) throw new ForbiddenError();
  const clean = validateThemeTokens(tokens);
  return db.transaction(async (tx) => {
    const [event] = await tx.select({ id: events.id, status: events.status }).from(events).where(eq(events.id, eventId)).for("update");
    if (!event) throw new NotFoundError("Etkinlik bulunamadı.");
    if (event.status === "archived") throw new ConflictError("Arşivlenmiş etkinliğin teması değiştirilemez.");
    const [{ v } = { v: 0 }] = await tx.select({ v: max(eventThemes.version) }).from(eventThemes)
      .where(eq(eventThemes.eventId, eventId));
    const [theme] = await tx.insert(eventThemes).values({ eventId, version: (v ?? 0) + 1, tokens: clean }).returning();
    await tx.update(events).set({ currentThemeId: theme!.id }).where(eq(events.id, eventId));
    await tx.insert(auditLogs).values({
      actorId: actor.userId, eventId, action: "theme.publish", entity: "event_theme", entityId: theme!.id,
      data: { version: theme!.version },
    });
    return theme!;
  });
}

/** Rol atama formu için etkinlik listesi (admin). */
export async function listEventsForAdmin(db: Db, actor: Actor) {
  if (!can(actor, "system.manage")) throw new ForbiddenError();
  return db.select({ id: events.id, name: events.name }).from(events).orderBy(desc(events.year));
}
