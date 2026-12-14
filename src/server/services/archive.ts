import { and, asc, count, desc, eq, inArray, ne } from "drizzle-orm";
import { publicSponsors } from "./budget";
import { eventStaff } from "./profile";
import { archiveMedia } from "./media";
import type { Db } from "../db/client";
import {
  applications, eventRoleAssignments, eventStages, eventThemes, events, games, publicVotes, teams, trainingSessions,
} from "../db/schema";
import { NotFoundError } from "../errors";
import { computeResults } from "./jury";
import { getJamState } from "./jam";

/**
 * Etkinlik arşivi (FR-18.1, SCR-19). Vitrin okumasıdır: oturum gerekmez, yalnızca `archived`
 * etkinlikler döner. Çıktıda kişisel veri yoktur (ad, e-posta, öğrenci no, jüri adı/yorumu);
 * yalnızca sayılar, takım adları ve yayındaki oyunlar (NFR-SEC.7).
 */

const archivedCols = {
  id: events.id, slug: events.slug, name: events.name, year: events.year, tagline: events.tagline,
  currentThemeId: events.currentThemeId, resultsRevealAt: events.resultsRevealAt, location: events.location,
};

/** Etkinliğin kendi tema sürümü; başka etkinliğin teması asla okunmaz (AT-20). */
async function themeTokens(db: Db, eventId: string, themeId: string | null) {
  if (!themeId) return {};
  const [t] = await db.select({ tokens: eventThemes.tokens }).from(eventThemes)
    .where(and(eq(eventThemes.id, themeId), eq(eventThemes.eventId, eventId)));
  return t?.tokens ?? {};
}

async function countBy(db: Db, eventIds: string[], table: typeof teams | typeof games) {
  if (!eventIds.length) return new Map<string, number>();
  const where = table === games
    ? and(inArray(games.eventId, eventIds), ne(games.status, "draft"))
    : inArray(table.eventId, eventIds);
  const rows = await db.select({ eventId: table.eventId, n: count() }).from(table).where(where).groupBy(table.eventId);
  return new Map(rows.map((r) => [r.eventId, r.n]));
}

/** SCR-19 liste: yıllar (filtre çipleri için) ve isteğe bağlı yıla göre süzülmüş arşiv etkinlikleri. */
export async function listArchive(db: Db, opts: { year?: number } = {}) {
  const all = await db.select(archivedCols).from(events).where(eq(events.status, "archived")).orderBy(desc(events.year), asc(events.name));
  const years = [...new Set(all.map((e) => e.year))];
  const list = opts.year === undefined ? all : all.filter((e) => e.year === opts.year);
  const ids = list.map((e) => e.id);
  const [teamN, gameN] = await Promise.all([countBy(db, ids, teams), countBy(db, ids, games)]);
  const out = await Promise.all(list.map(async (e) => ({
    slug: e.slug, name: e.name, year: e.year, tagline: e.tagline,
    tokens: await themeTokens(db, e.id, e.currentThemeId),
    teams: teamN.get(e.id) ?? 0, games: gameN.get(e.id) ?? 0,
  })));
  return { years, events: out };
}

/** SCR-19 etkinlik sayfası: kendi teması, istatistikler, Hall of Fame, kayıtlı oyunlar, 7 dünya. */
export async function getArchivedEvent(db: Db, slug: string, now = new Date()) {
  const [e] = await db.select(archivedCols).from(events).where(and(eq(events.slug, slug), eq(events.status, "archived")));
  if (!e) throw new NotFoundError("Arşivde böyle bir etkinlik yok.");

  const n = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;
  const [tokens, stages, applicationsN, participantsN, teamsN, gamesN, publishedN, votesN, sessionsN, published] = await Promise.all([
    themeTokens(db, e.id, e.currentThemeId),
    db.select({ code: eventStages.code, title: eventStages.title, startsAt: eventStages.startsAt, endsAt: eventStages.endsAt })
      .from(eventStages).where(eq(eventStages.eventId, e.id)).orderBy(asc(eventStages.position)),
    n(db.select({ n: count() }).from(applications).where(eq(applications.eventId, e.id))),
    n(db.select({ n: count() }).from(eventRoleAssignments).where(and(eq(eventRoleAssignments.eventId, e.id), eq(eventRoleAssignments.role, "participant")))),
    n(db.select({ n: count() }).from(teams).where(eq(teams.eventId, e.id))),
    n(db.select({ n: count() }).from(games).where(and(eq(games.eventId, e.id), ne(games.status, "draft")))),
    n(db.select({ n: count() }).from(games).where(and(eq(games.eventId, e.id), eq(games.status, "published")))),
    n(db.select({ n: count() }).from(publicVotes).where(eq(publicVotes.eventId, e.id))),
    n(db.select({ n: count() }).from(trainingSessions).where(eq(trainingSessions.eventId, e.id))),
    db.select({ gameId: games.id, title: games.title, description: games.description, teamName: teams.name })
      .from(games).innerJoin(teams, eq(teams.id, games.teamId))
      .where(and(eq(games.eventId, e.id), eq(games.status, "published"))).orderBy(asc(teams.position)),
  ]);

  // Sonuç açıklama kuralı (FR-13.3) arşivde de geçerli: açıklanmadıysa kazanan gösterilmez.
  let results: null | {
    podium: { place: number; gameId: string; title: string; teamName: string; published: boolean; total: number | null }[];
    awards: { name: string; kind: string; winners: { gameId: string; title: string; teamName: string; published: boolean }[] }[];
  } = null;
  if (e.resultsRevealAt && now >= e.resultsRevealAt) {
    const r = await computeResults(db, e.id);
    results = {
      podium: r.ranking.filter((g) => g.place !== null && g.place <= 3)
        .map((g) => ({ place: g.place!, gameId: g.gameId, title: g.title, teamName: g.teamName, published: g.published, total: g.total })),
      awards: r.awards.map((a) => ({ name: a.name, kind: a.kind, winners: a.winners.map(({ gameId, title, teamName, published }) => ({ gameId, title, teamName, published })) })),
    };
  }

  // Yarışma teması jam servisinden okunur: açıklanma zamanı gelmeden değer çıkmaz (AT-11).
  const { theme } = await getJamState(db, null, e.id, now);
  // Eğitim programı: başlık ve tarih; eğitmen adı yalnızca ekip listesindeki (profili açık) kişiler için.
  const [program, sponsors, staff] = await Promise.all([
    db.select({ title: trainingSessions.title, startsAt: trainingSessions.startsAt, endsAt: trainingSessions.endsAt })
      .from(trainingSessions).where(eq(trainingSessions.eventId, e.id)).orderBy(asc(trainingSessions.startsAt)),
    publicSponsors(db, e.id),
    eventStaff(db, e.id),
  ]);

  return {
    event: { slug: e.slug, name: e.name, year: e.year, tagline: e.tagline, location: e.location, theme },
    program, sponsors, staff,
    tokens, stages,
    stats: { applications: applicationsN, participants: participantsN, teams: teamsN, games: gamesN, publishedGames: publishedN, votes: votesN, sessions: sessionsN },
    results, games: published,
    media: await archiveMedia(db, e.id),
  };
}
