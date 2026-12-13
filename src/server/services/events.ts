import { and, asc, desc, eq, isNotNull, lte, max } from "drizzle-orm";
import type { Actor } from "../auth/can";
import { can } from "../auth/can";
import type { Db } from "../db/client";
import { announcements, auditLogs, eventFaqs, eventStages, eventThemes, events } from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors";
import { publicSponsors } from "./budget";
import { validateThemeTokens } from "./theme.schema";

/** Vitrine açık etkinlik alanları. Jam teması burada bilerek yok (AT-11). */
const publicEventColumns = {
  id: events.id, slug: events.slug, name: events.name, year: events.year, status: events.status,
  tagline: events.tagline, quota: events.quota, applicationOpensAt: events.applicationOpensAt,
  applicationClosesAt: events.applicationClosesAt, jamStartsAt: events.jamStartsAt,
  themeRevealAt: events.themeRevealAt, currentThemeId: events.currentThemeId,
};

export type PublicEvent = Awaited<ReturnType<typeof getLandingData>>["event"];

/** Açılış sayfası (SCR-01) verisi: öne çıkan etkinlik, bölümler, duyurular, sıradaki tarih. */
export async function getLandingData(db: Db, now = new Date()) {
  const [event] = await db.select(publicEventColumns).from(events)
    .where(eq(events.status, "published")).orderBy(desc(events.year)).limit(1);
  if (!event) return { event: null, stages: [], news: [], theme: null, nextMilestone: null, archived: [], faqs: [], sponsors: [] };

  const [stages, news, theme, archived, faqs, sponsors] = await Promise.all([
    db.select().from(eventStages).where(eq(eventStages.eventId, event.id)).orderBy(asc(eventStages.position)),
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
  ]);

  const candidates = [
    { label: "Başvurular açılıyor", at: event.applicationOpensAt },
    { label: "Başvurular kapanıyor", at: event.applicationClosesAt },
    { label: "Tema açıklanıyor", at: event.themeRevealAt },
  ].filter((c): c is { label: string; at: Date } => !!c.at && c.at > now)
    .sort((a, b) => a.at.getTime() - b.at.getTime());

  return { event, stages, news, theme, archived, faqs, sponsors, nextMilestone: candidates[0] ?? null };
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
