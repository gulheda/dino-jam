import { and, asc, count, eq, inArray, isNotNull } from "drizzle-orm";
import { can, type Actor } from "../auth/can";
import type { Db } from "../db/client";
import { auditLogs, awards, eventRoleAssignments, events, gameMedia, games, gameVersions, juryScores, publicVotes, teamMembers, teams, users } from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { awardWinners, rankGames, type AwardDef } from "@/lib/results";
import { getEventSettings } from "./event-settings";
import { gameDetails } from "./games";
import { awardInput, juryScoreInput, scheduleInput } from "./jury.schema";
import { parse } from "./validation";

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const revealed = (e: { resultsRevealAt: Date | null }, now: Date) => !!e.resultsRevealAt && now >= e.resultsRevealAt;
const LOCKED = "Sonuçlar açıklandı; puanlar ve ödüller artık değiştirilemez.";

async function eventTimes(db: Db, eventId: string) {
  const [e] = await db.select({ id: events.id, name: events.name, slug: events.slug, status: events.status, jamEndsAt: events.jamEndsAt, resultsRevealAt: events.resultsRevealAt, votingClosesAt: events.votingClosesAt })
    .from(events).where(eq(events.id, eventId));
  if (!e) throw new NotFoundError("Etkinlik bulunamadı.");
  return e;
}

/** Jüriye açılan oyunlar: kesinleşmiş ya da yayındaki oyunlar. */
async function judgedGames(db: Db, eventId: string) {
  return db.select({ gameId: games.id, title: games.title, teamId: teams.id, teamName: teams.name, status: games.status, finalVersionId: games.finalVersionId })
    .from(games).innerJoin(teams, eq(teams.id, games.teamId))
    .where(and(eq(games.eventId, eventId), isNotNull(games.finalVersionId), inArray(games.status, ["submitted", "published"])))
    .orderBy(asc(teams.position));
}

// ── Jüri masası (SCR-15) ───────────────────────────────────

export async function listJuryGames(db: Db, actor: Actor, eventId: string) {
  if (!can(actor, "jury.score", { eventId })) throw new ForbiddenError();
  const e = await eventTimes(db, eventId);
  const list = await judgedGames(db, eventId);
  const mine = await db.select({ gameId: juryScores.gameId, status: juryScores.status }).from(juryScores)
    .where(and(eq(juryScores.eventId, eventId), eq(juryScores.juryId, actor.userId)));
  const st = new Map(mine.map((m) => [m.gameId, m.status]));
  const out = list.map((g) => ({ gameId: g.gameId, title: g.title, teamName: g.teamName, myStatus: (st.get(g.gameId) ?? "none") as "none" | "draft" | "submitted" }));
  return { event: e, games: out, done: out.filter((g) => g.myStatus === "submitted").length, total: out.length, locked: revealed(e, new Date()) };
}

async function gameForJury(db: Db, actor: Actor, gameId: string) {
  if (!isUuid(gameId)) throw new NotFoundError("Oyun bulunamadı.");
  const [g] = await db.select({ id: games.id, eventId: games.eventId, title: games.title, description: games.description, status: games.status, finalVersionId: games.finalVersionId, teamName: teams.name })
    .from(games).innerJoin(teams, eq(teams.id, games.teamId)).where(eq(games.id, gameId));
  if (!g) throw new NotFoundError("Oyun bulunamadı.");
  if (!can(actor, "jury.score", { eventId: g.eventId })) throw new ForbiddenError("Bu etkinlikte jüri değilsin.");
  return g;
}

/** Jüri yalnızca kendi puan satırını görür (AT-14). */
export async function getJuryDesk(db: Db, actor: Actor, gameId: string, now = new Date()) {
  const g = await gameForJury(db, actor, gameId);
  const [e, settings] = await Promise.all([eventTimes(db, g.eventId), getEventSettings(db, g.eventId)]);
  const [mine] = await db.select({ scores: juryScores.scores, feedback: juryScores.feedback, status: juryScores.status, updatedAt: juryScores.updatedAt })
    .from(juryScores).where(and(eq(juryScores.gameId, g.id), eq(juryScores.juryId, actor.userId)));
  const [version] = g.finalVersionId
    ? await db.select({ kind: gameVersions.kind, entryPath: gameVersions.entryPath, externalUrl: gameVersions.externalUrl, playKey: gameVersions.playKey, number: gameVersions.number })
      .from(gameVersions).where(eq(gameVersions.id, g.finalVersionId))
    : [];
  const details = await gameDetails(db, g.id, { fullNames: false });
  return { game: g, details, version: version ?? null, criteria: settings.jury.criteria, mine: mine ?? null, locked: revealed(e, now), judgeable: !!g.finalVersionId && g.status !== "draft" };
}

export async function saveJuryScore(db: Db, actor: Actor, gameId: string, raw: unknown, now = new Date()) {
  const g = await gameForJury(db, actor, gameId);
  // Şema yalnızca puan, geri bildirim ve gönder bayrağını alır; jüri kimliği oturumdan gelir.
  const input = parse(juryScoreInput, raw, "Puanlarda düzeltilmesi gereken alanlar var.");
  const { criteria } = (await getEventSettings(db, g.eventId)).jury;
  const fields: Record<string, string[]> = {};
  const scores: Record<string, number> = {};
  for (const c of criteria) {
    const v = input.scores[c.name];
    const n = typeof v === "string" ? (v.trim() === "" ? NaN : Number(v)) : v;
    if (n === undefined || !Number.isInteger(n) || n < 0 || n > 10) fields[`score:${c.name}`] = ["0 ile 10 arasında tam sayı gir."];
    else scores[c.name] = n;
  }
  if (Object.keys(fields).length) throw new ValidationError("Puanlarda düzeltilmesi gereken alanlar var.", fields);
  const status = input.submit ? "submitted" as const : "draft" as const;

  await db.transaction(async (tx) => {
    const [e] = await tx.select({ resultsRevealAt: events.resultsRevealAt }).from(events).where(eq(events.id, g.eventId)).for("update");
    if (revealed(e!, now)) throw new ConflictError(LOCKED);
    const [cur] = await tx.select({ status: games.status, finalVersionId: games.finalVersionId }).from(games).where(eq(games.id, g.id));
    if (!cur?.finalVersionId || cur.status === "draft") throw new ConflictError("Bu oyun kesinleşmedi; henüz puanlanamaz.");
    const values = { scores, feedback: input.feedback, status, submittedAt: status === "submitted" ? now : null, updatedAt: now };
    await tx.insert(juryScores).values({ eventId: g.eventId, gameId: g.id, juryId: actor.userId, ...values })
      .onConflictDoUpdate({ target: [juryScores.gameId, juryScores.juryId], set: values });
    if (status === "submitted") {
      await tx.insert(auditLogs).values({ actorId: actor.userId, eventId: g.eventId, action: "jury.score_submitted", entity: "game", entityId: g.id });
    }
  });
  return { status };
}

// ── Organizatör (SCR-26) ───────────────────────────────────

export async function juryProgress(db: Db, actor: Actor, eventId: string) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const list = await judgedGames(db, eventId);
  const jurors = await db.selectDistinct({ userId: users.id, fullName: users.fullName }).from(eventRoleAssignments)
    .innerJoin(users, eq(users.id, eventRoleAssignments.userId))
    .where(and(eq(eventRoleAssignments.eventId, eventId), eq(eventRoleAssignments.role, "jury"))).orderBy(asc(users.fullName));
  const rows = await db.select({ gameId: juryScores.gameId, juryId: juryScores.juryId, status: juryScores.status }).from(juryScores).where(eq(juryScores.eventId, eventId));
  const ids = new Set(list.map((g) => g.gameId));
  const cell = new Map(rows.filter((r) => ids.has(r.gameId)).map((r) => [`${r.juryId}:${r.gameId}`, r.status]));
  const matrix = jurors.map((j) => ({
    ...j,
    cells: list.map((g) => cell.get(`${j.userId}:${g.gameId}`) ?? "none"),
  }));
  const out = matrix.map((m) => ({ ...m, submitted: m.cells.filter((c) => c === "submitted").length, drafts: m.cells.filter((c) => c === "draft").length }));
  const submitted = out.reduce((n, j) => n + j.submitted, 0);
  return { games: list.map((g) => ({ gameId: g.gameId, title: g.title, teamName: g.teamName })), jurors: out, missing: jurors.length * list.length - submitted, total: jurors.length * list.length };
}

export async function setResultsSchedule(db: Db, actor: Actor, eventId: string, raw: unknown, now = new Date()) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const input = parse(scheduleInput, raw, "Takvimde düzeltilmesi gereken alanlar var.");
  await db.transaction(async (tx) => {
    const [e] = await tx.select({ resultsRevealAt: events.resultsRevealAt, status: events.status }).from(events).where(eq(events.id, eventId)).for("update");
    if (!e) throw new NotFoundError("Etkinlik bulunamadı.");
    if (revealed(e, now)) throw new ConflictError("Sonuçlar açıklandı; takvim değiştirilemez.");
    await tx.update(events).set({ resultsRevealAt: input.resultsRevealAt, votingClosesAt: input.votingClosesAt }).where(eq(events.id, eventId));
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "results.scheduled", entity: "event", entityId: eventId,
      data: { resultsRevealAt: input.resultsRevealAt?.toISOString() ?? null, votingClosesAt: input.votingClosesAt?.toISOString() ?? null } });
  });
}

async function assertNotRevealed(db: Db, eventId: string, now: Date) {
  const e = await eventTimes(db, eventId);
  if (revealed(e, now)) throw new ConflictError(LOCKED);
  return e;
}

export async function addAward(db: Db, actor: Actor, eventId: string, raw: unknown, now = new Date()) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const input = parse(awardInput, raw, "Ödülde düzeltilmesi gereken alanlar var.");
  await assertNotRevealed(db, eventId, now);
  const row = { eventId, name: input.name, kind: input.kind, rank: null as number | null, criterion: null as string | null, gameId: null as string | null };
  if (input.kind === "rank") {
    if (!input.rank) throw new ValidationError("Sıra gir.", { rank: ["Kaçıncı sıra? 1–10."] });
    row.rank = input.rank;
  } else if (input.kind === "criterion") {
    const { criteria } = (await getEventSettings(db, eventId)).jury;
    if (!input.criterion || !criteria.some((c) => c.name === input.criterion)) throw new ValidationError("Kriter seç.", { criterion: ["Jüri kriterlerinden birini seç."] });
    row.criterion = input.criterion;
  } else if (input.kind === "special") {
    const ok = input.gameId && isUuid(input.gameId) && (await judgedGames(db, eventId)).some((g) => g.gameId === input.gameId);
    if (!ok) throw new ValidationError("Oyun seç.", { gameId: ["Kesinleşmiş bir oyun seç."] });
    row.gameId = input.gameId!;
  }
  const [{ n }] = await db.select({ n: count() }).from(awards).where(eq(awards.eventId, eventId)) as [{ n: number }];
  const [a] = await db.insert(awards).values({ ...row, position: n }).returning({ id: awards.id });
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "award.added", entity: "award", entityId: a!.id, data: { name: input.name, kind: input.kind } });
  return { id: a!.id };
}

export async function deleteAward(db: Db, actor: Actor, awardId: string, now = new Date()) {
  if (!isUuid(awardId)) throw new NotFoundError("Ödül bulunamadı.");
  const [a] = await db.select().from(awards).where(eq(awards.id, awardId));
  if (!a) throw new NotFoundError("Ödül bulunamadı.");
  if (!can(actor, "event.manage", { eventId: a.eventId })) throw new ForbiddenError();
  await assertNotRevealed(db, a.eventId, now);
  await db.delete(awards).where(eq(awards.id, awardId));
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId: a.eventId, action: "award.deleted", entity: "award", entityId: awardId, data: { name: a.name } });
}

// ── Sonuçlar ───────────────────────────────────────────────

/** İç hesap: yalnızca gönderilmiş puanlar sayılır. Çağıran yetkiyi ve açıklama zamanını denetler. */
export async function computeResults(db: Db, eventId: string) {
  const [list, settings, sheets, votes, defs] = await Promise.all([
    judgedGames(db, eventId),
    getEventSettings(db, eventId),
    db.select({ gameId: juryScores.gameId, scores: juryScores.scores }).from(juryScores).where(and(eq(juryScores.eventId, eventId), eq(juryScores.status, "submitted"))),
    db.select({ gameId: publicVotes.gameId, n: count() }).from(publicVotes).where(eq(publicVotes.eventId, eventId)).groupBy(publicVotes.gameId),
    db.select({ id: awards.id, name: awards.name, kind: awards.kind, rank: awards.rank, criterion: awards.criterion, gameId: awards.gameId }).from(awards).where(eq(awards.eventId, eventId)).orderBy(asc(awards.position)),
  ]);
  const vOf = new Map(votes.map((v) => [v.gameId, v.n]));
  const ranked = rankGames(list.map((g) => ({ gameId: g.gameId, sheets: sheets.filter((s) => s.gameId === g.gameId).map((s) => s.scores), votes: vOf.get(g.gameId) ?? 0 })),
    settings.jury.criteria, settings.jury.tieBreak);
  const meta = new Map(list.map((g) => [g.gameId, { title: g.title, teamName: g.teamName, published: g.status === "published" }]));
  const ranking = ranked.map((r) => ({ ...r, ...meta.get(r.gameId)! }));
  const awardsOut = (defs as AwardDef[]).map((a) => ({
    id: a.id, name: a.name, kind: a.kind, rank: a.rank, criterion: a.criterion,
    winners: awardWinners(a, ranked).map((id) => ({ gameId: id, ...meta.get(id)! })),
  }));
  return { criteria: settings.jury.criteria, tieBreak: settings.jury.tieBreak, ranking, awards: awardsOut };
}

export async function getResultsPreview(db: Db, actor: Actor, eventId: string) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const e = await eventTimes(db, eventId);
  return { event: e, ...(await computeResults(db, eventId)) };
}

/** SCR-16: açıklanmadan önce yalnızca zaman döner; hiçbir puan, oy ya da ödül sahibi hesaplanmaz (FR-13.3). */
export async function getPublicResults(db: Db, slug: string, now = new Date()) {
  const [e] = await db.select({ id: events.id, name: events.name, slug: events.slug, status: events.status, resultsRevealAt: events.resultsRevealAt })
    .from(events).where(eq(events.slug, slug));
  if (!e || e.status === "draft") throw new NotFoundError("Etkinlik bulunamadı.");
  const event = { name: e.name, slug: e.slug, resultsRevealAt: e.resultsRevealAt };
  if (!revealed(e, now)) return { revealed: false as const, event, serverNow: now };
  const r = await computeResults(db, e.id);
  return {
    revealed: true as const, event, serverNow: now, criteria: r.criteria,
    ranking: r.ranking.map(({ gameId, title, teamName, total, place, votes, published, averages }) => ({ gameId, title, teamName, total, place, votes, published, averages })),
    awards: r.awards.map(({ name, kind, winners }) => ({ name, kind, winners: winners.map(({ gameId, title, teamName, published }) => ({ gameId, title, teamName, published })) })),
  };
}

/** Takıma isimsiz jüri geri bildirimi; yalnızca sonuçlar açıklandıktan sonra. */
export async function teamFeedback(db: Db, actor: Actor, teamId: string, now = new Date()) {
  if (!isUuid(teamId)) throw new NotFoundError("Takım bulunamadı.");
  const [t] = await db.select({ eventId: teams.eventId }).from(teams).where(eq(teams.id, teamId));
  if (!t) throw new NotFoundError("Takım bulunamadı.");
  const [m] = await db.select({ u: teamMembers.userId }).from(teamMembers).where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, actor.userId)));
  if (!m) throw new ForbiddenError("Bu takımın üyesi değilsin.");
  if (!revealed(await eventTimes(db, t.eventId), now)) throw new ForbiddenError("Geri bildirimler sonuçlarla birlikte açılır.");
  const rows = await db.select({ feedback: juryScores.feedback }).from(juryScores).innerJoin(games, eq(games.id, juryScores.gameId))
    .where(and(eq(games.teamId, teamId), eq(juryScores.status, "submitted"))).orderBy(asc(juryScores.submittedAt));
  return rows.map((r) => r.feedback).filter((f) => f.length > 0);
}

// ── Halkın favorisi (FR-13.4) ──────────────────────────────

export function votingOpen(e: { resultsRevealAt: Date | null; votingClosesAt: Date | null }, now: Date) {
  return (!e.votingClosesAt || now < e.votingClosesAt) && !revealed(e, now);
}

/**
 * Kişi başına tek oy: PK(event_id, user_id) + ON CONFLICT DO NOTHING. Eş zamanlı iki istekten
 * yalnızca biri satır yazar; diğeri 409 alır (AT-24).
 */
export async function castVote(db: Db, actor: Actor, gameId: string, now = new Date()) {
  if (!isUuid(gameId)) throw new NotFoundError("Oyun bulunamadı.");
  const [g] = await db.select({ id: games.id, eventId: games.eventId, teamId: games.teamId, status: games.status }).from(games).where(eq(games.id, gameId));
  if (!g || g.status !== "published") throw new NotFoundError("Oyun bulunamadı.");
  if (!votingOpen(await eventTimes(db, g.eventId), now)) throw new ConflictError("Halkın favorisi oylaması kapandı.");
  const [m] = await db.select({ u: teamMembers.userId }).from(teamMembers).where(and(eq(teamMembers.teamId, g.teamId), eq(teamMembers.userId, actor.userId)));
  if (m) throw new ForbiddenError("Kendi takımının oyununa oy veremezsin.");
  const inserted = await db.insert(publicVotes).values({ eventId: g.eventId, userId: actor.userId, gameId: g.id })
    .onConflictDoNothing({ target: [publicVotes.eventId, publicVotes.userId] }).returning({ gameId: publicVotes.gameId });
  if (inserted.length === 0) throw new ConflictError("Bu etkinlikte oyunu zaten kullandın; her kişinin tek oyu var.");
  return { gameId: g.id };
}

export async function myVote(db: Db, actor: Actor, eventId: string) {
  const [v] = await db.select({ gameId: publicVotes.gameId }).from(publicVotes).where(and(eq(publicVotes.eventId, eventId), eq(publicVotes.userId, actor.userId)));
  return v?.gameId ?? null;
}

/** Yayındaki oyunlar listesi (/oyunlar). */
export async function listPublishedGames(db: Db, now = new Date()) {
  const rows = await db.select({ gameId: games.id, title: games.title, description: games.description, genre: games.genre, teamName: teams.name, eventId: events.id, eventName: events.name, eventSlug: events.slug, resultsRevealAt: events.resultsRevealAt, votingClosesAt: events.votingClosesAt, publishedAt: games.publishedAt })
    .from(games).innerJoin(teams, eq(teams.id, games.teamId)).innerJoin(events, eq(events.id, games.eventId))
    .where(eq(games.status, "published")).orderBy(asc(events.name), asc(teams.position));
  const covers = rows.length
    ? await db.select({ gameId: gameMedia.gameId, id: gameMedia.id }).from(gameMedia)
      .where(and(inArray(gameMedia.gameId, rows.map((r) => r.gameId)), eq(gameMedia.kind, "cover")))
    : [];
  const coverOf = new Map(covers.map((c) => [c.gameId, c.id]));
  return rows.map(({ resultsRevealAt, votingClosesAt, ...r }) => ({ ...r, coverId: coverOf.get(r.gameId) ?? null, votingOpen: votingOpen({ resultsRevealAt, votingClosesAt }, now), resultsRevealed: revealed({ resultsRevealAt }, now) }));
}

/** SCR-14 oy kutusu durumu. Oy sayısı açıklanmadan gösterilmez. */
export async function voteState(db: Db, actor: Actor | null, game: { gameId: string; eventId: string; teamId: string; status: string }, now = new Date()) {
  const e = await eventTimes(db, game.eventId);
  const open = game.status === "published" && votingOpen(e, now);
  if (!actor) return { open, mine: null as string | null, ownTeam: false, eventSlug: e.slug, revealed: revealed(e, now) };
  const [m] = await db.select({ u: teamMembers.userId }).from(teamMembers).where(and(eq(teamMembers.teamId, game.teamId), eq(teamMembers.userId, actor.userId)));
  return { open, mine: await myVote(db, actor, game.eventId), ownTeam: !!m, eventSlug: e.slug, revealed: revealed(e, now) };
}
