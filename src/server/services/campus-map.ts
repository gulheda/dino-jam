import { and, count, desc, eq, isNotNull, lte } from "drizzle-orm";
import { stageState } from "@/lib/format";
import type { Db } from "../db/client";
import { announcements, events, games, mediaItems, trainingSessions } from "../db/schema";
import { getLandingData } from "./events";

/**
 * SCR-02 harita kapılarının canlı bilgisi (FR-02.5). Vitrin okuması: oturum gerekmez.
 * Yarışma teması (AT-11) ve kişisel veri dönmez; sonuçlar açıklanma zamanından önce "açıklandı" sayılmaz.
 */
export async function getMapData(db: Db, now = new Date()) {
  const landing = await getLandingData(db, now);
  const archived = landing.archived.map((a) => ({ slug: a.slug, name: a.name, year: a.year }));
  const e = landing.event;
  if (!e) return { event: null, activeStage: null, nextMilestone: null, latestNews: null, sessions: 0, games: 0, media: 0, results: null, archived };

  const [sessionsN, gamesN, mediaN, [times], [news]] = await Promise.all([
    db.select({ n: count() }).from(trainingSessions).where(eq(trainingSessions.eventId, e.id)).then((r) => r[0]?.n ?? 0),
    db.select({ n: count() }).from(games).where(and(eq(games.eventId, e.id), eq(games.status, "published"))).then((r) => r[0]?.n ?? 0),
    db.select({ n: count() }).from(mediaItems).where(and(eq(mediaItems.eventId, e.id), eq(mediaItems.status, "approved"))).then((r) => r[0]?.n ?? 0),
    db.select({ resultsRevealAt: events.resultsRevealAt }).from(events).where(eq(events.id, e.id)),
    db.select({ title: announcements.title, publishedAt: announcements.publishedAt }).from(announcements)
      .where(and(eq(announcements.eventId, e.id), eq(announcements.isPublic, true), isNotNull(announcements.publishedAt), lte(announcements.publishedAt, now)))
      .orderBy(desc(announcements.publishedAt)).limit(1),
  ]);
  const active = landing.stages.find((s) => stageState(s.startsAt, s.endsAt, now) === "active");
  const revealed = !!times?.resultsRevealAt && now >= times.resultsRevealAt;
  return {
    event: { name: e.name, slug: e.slug },
    activeStage: active ? { code: active.code, title: active.title } : null,
    nextMilestone: landing.nextMilestone ? { label: landing.nextMilestone.label, at: landing.nextMilestone.at.toISOString() } : null,
    latestNews: news ? { title: news.title } : null,
    sessions: sessionsN, games: gamesN, media: mediaN,
    results: revealed ? { slug: e.slug } : null,
    archived,
  };
}

export type MapData = Awaited<ReturnType<typeof getMapData>>;
