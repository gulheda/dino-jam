import { and, asc, count, desc, eq, inArray, max } from "drizzle-orm";
import { can, type Actor } from "../auth/can";
import { randomToken } from "../auth/tokens";
import type { Db } from "../db/client";
import { auditLogs, events, gameAssets, gameMedia, gameVersions, games, teamMembers, teams, users } from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import type { BlobStore } from "../storage";
import { parseGamePackage, safeAssetPath, safeExternalUrl } from "@/lib/game-package";
import { prepareMedia } from "../files/media";
import { finalizeInput, gameInfoInput, gameMediaInput, MAX_SCREENSHOTS, versionInput, type GameMediaKind } from "./games.schema";
import { assertGameQuota } from "./operations";
import { parse } from "./validation";

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const PLAY_KEY = /^[A-Za-z0-9_-]{20,64}$/;
const LATE = "Teslim süresi doldu; oyun artık değiştirilemez.";

async function teamOf(db: Db, teamId: string) {
  if (!isUuid(teamId)) throw new NotFoundError("Takım bulunamadı.");
  const [t] = await db.select({ id: teams.id, name: teams.name, eventId: teams.eventId, eventName: events.name, jamEndsAt: events.jamEndsAt })
    .from(teams).innerJoin(events, eq(events.id, teams.eventId)).where(eq(teams.id, teamId));
  if (!t) throw new NotFoundError("Takım bulunamadı.");
  return t;
}

/** Üyelik her istekte veritabanından okunur (AT-12 ilkesi). */
async function isMember(db: Db, teamId: string, userId: string) {
  const [m] = await db.select({ u: teamMembers.userId }).from(teamMembers).where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId)));
  return !!m;
}

async function memberTeam(db: Db, actor: Actor, teamId: string) {
  const t = await teamOf(db, teamId);
  if (!(await isMember(db, t.id, actor.userId))) throw new ForbiddenError("Bu takımın üyesi değilsin.");
  return t;
}

const isLate = (end: Date | null, now: Date) => !!end && now >= end;

async function auditLate(db: Db, actor: Actor, t: { id: string; eventId: string }, what: string) {
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId: t.eventId, action: "game.late_rejected", entity: "team", entityId: t.id, data: { what } });
}

/**
 * Kilitli işlem: etkinlik satırı FOR UPDATE ile okunur, son tarih sunucu saatiyle
 * transaction içinde yeniden denetlenir (uzatma ile yarış olmasın).
 */
async function lockedGame(tx: Db, t: { id: string; eventId: string }, now: Date) {
  const [e] = await tx.select({ jamEndsAt: events.jamEndsAt, status: events.status }).from(events).where(eq(events.id, t.eventId)).for("update");
  if (!e) throw new NotFoundError("Etkinlik bulunamadı.");
  if (e.status === "archived") throw new ConflictError("Arşivlenmiş etkinlik salt okunur.");
  if (isLate(e.jamEndsAt, now)) throw new ConflictError(LATE);
  const [g] = await tx.select().from(games).where(eq(games.teamId, t.id)).for("update");
  return g ?? null;
}

/** Hata son tarihten kaynaklandıysa denetim izi bırakıp yeniden fırlat. */
async function withLateAudit<T>(db: Db, actor: Actor, t: { id: string; eventId: string }, what: string, fn: () => Promise<T>) {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ConflictError && err.message === LATE) await auditLate(db, actor, t, what);
    throw err;
  }
}

// ── Takım tarafı (SCR-13) ──────────────────────────────────

export async function getTeamGame(db: Db, actor: Actor, teamId: string, now = new Date()) {
  const t = await teamOf(db, teamId);
  if (!can(actor, "event.manage", { eventId: t.eventId }) && !(await isMember(db, t.id, actor.userId))) {
    throw new ForbiddenError("Bu takımın üyesi değilsin.");
  }
  const [g] = await db.select().from(games).where(eq(games.teamId, t.id));
  const versions = g
    ? await db.select({
      id: gameVersions.id, number: gameVersions.number, kind: gameVersions.kind, entryPath: gameVersions.entryPath,
      externalUrl: gameVersions.externalUrl, notes: gameVersions.notes, playKey: gameVersions.playKey, totalBytes: gameVersions.totalBytes,
      createdAt: gameVersions.createdAt, createdByName: users.fullName,
    }).from(gameVersions).leftJoin(users, eq(users.id, gameVersions.createdBy)).where(eq(gameVersions.gameId, g.id)).orderBy(desc(gameVersions.number))
    : [];
  const [media, members] = await Promise.all([
    g ? mediaOf(db, g.id) : Promise.resolve([]),
    db.select({ userId: users.id, fullName: users.fullName, gameRole: teamMembers.gameRole })
      .from(teamMembers).innerJoin(users, eq(users.id, teamMembers.userId)).where(eq(teamMembers.teamId, t.id)).orderBy(asc(users.fullName)),
  ]);
  const { jamEndsAt, ...team } = t;
  return { team, game: g ?? null, versions, media, members, deadline: jamEndsAt, locked: isLate(jamEndsAt, now), serverNow: now };
}

export async function saveGameInfo(db: Db, actor: Actor, teamId: string, raw: unknown, now = new Date()) {
  const t = await memberTeam(db, actor, teamId);
  const input = parse(gameInfoInput, raw, "Oyun bilgisi eksik.");
  return withLateAudit(db, actor, t, "info", () => db.transaction(async (tx) => {
    const g = await lockedGame(tx as unknown as Db, t, now);
    if (g?.status === "published") throw new ConflictError("Yayındaki oyunun bilgisi değiştirilemez.");
    const { roles, ...info } = input;
    // Görevler yalnızca bu takımın üyelerine yazılır; başka kimlik yok sayılır.
    const members = await tx.select({ userId: teamMembers.userId }).from(teamMembers).where(eq(teamMembers.teamId, t.id));
    for (const m of members) {
      if (m.userId in roles) {
        await tx.update(teamMembers).set({ gameRole: roles[m.userId] || null })
          .where(and(eq(teamMembers.teamId, t.id), eq(teamMembers.userId, m.userId)));
      }
    }
    if (g) {
      await tx.update(games).set({ ...info, updatedAt: now }).where(eq(games.id, g.id));
      return { id: g.id };
    }
    const [n] = await tx.insert(games).values({ eventId: t.eventId, teamId: t.id, ...info }).returning({ id: games.id });
    return { id: n!.id };
  }));
}

export type GameUpload = { name: string; bytes: Uint8Array };

export async function saveVersion(db: Db, actor: Actor, teamId: string, raw: unknown, upload: GameUpload | undefined, now: Date, store: BlobStore) {
  const t = await memberTeam(db, actor, teamId);
  const input = parse(versionInput, raw, "Sürüm bilgisi eksik.");
  // Dosyalar yazılmadan önce erken red: geç gelen paket depoya hiç düşmez (AT-13).
  if (isLate(t.jamEndsAt, now)) {
    await auditLate(db, actor, t, "version");
    throw new ConflictError(LATE);
  }

  const hasFile = !!upload && upload.bytes.byteLength > 0;
  let build: { kind: "html" | "zip"; entryPath: string; assets: { path: string; storageKey: string; contentType: string; contentEncoding: string | null; bytes: Uint8Array }[]; totalBytes: number }
    | { kind: "link"; externalUrl: string };
  if (hasFile) {
    const p = parseGamePackage(upload.name, upload.bytes);
    if (!p.ok) throw new ValidationError("Oyun paketi kabul edilmedi.", { file: [p.reason] });
    build = { kind: p.kind, entryPath: p.entryPath, totalBytes: p.totalBytes,
      assets: p.assets.map((a) => ({ ...a, storageKey: `game/${randomToken()}` })) };
  } else if (input.externalUrl) {
    const url = safeExternalUrl(input.externalUrl);
    if (!url) throw new ValidationError("Bağlantı kabul edilmedi.", { externalUrl: ["Bağlantı https:// ile başlamalı."] });
    build = { kind: "link", externalUrl: url };
  } else {
    throw new ValidationError("Bir .html/.zip dosyası ya da https bağlantısı ekle.", { file: ["Dosya seç ya da aşağıya bağlantı gir."] });
  }

  if (build.kind !== "link") await assertGameQuota(db, t.eventId, t.id, build.totalBytes);
  const written: string[] = [];
  try {
    if (build.kind !== "link") {
      for (const a of build.assets) { await store.put(a.storageKey, a.bytes); written.push(a.storageKey); }
    }
    return await withLateAudit(db, actor, t, "version", () => db.transaction(async (tx) => {
      let g = await lockedGame(tx as unknown as Db, t, now);
      if (g && g.status !== "draft") throw new ConflictError(g.status === "published" ? "Oyun yayında; yeni sürüm eklenemez." : "Oyun kesinleşti; yeni sürüm için önce kesinleştirmeyi geri al.");
      if (!g) {
        const [created] = await tx.insert(games).values({ eventId: t.eventId, teamId: t.id, title: t.name }).returning();
        g = created!;
      }
      const [{ n }] = await tx.select({ n: max(gameVersions.number) }).from(gameVersions).where(eq(gameVersions.gameId, g!.id)) as [{ n: number | null }];
      const number = (n ?? 0) + 1;
      const [v] = await tx.insert(gameVersions).values({
        gameId: g!.id, number, kind: build.kind, notes: input.notes, playKey: randomToken(), createdBy: actor.userId,
        ...(build.kind === "link" ? { externalUrl: build.externalUrl } : { entryPath: build.entryPath, totalBytes: build.totalBytes }),
      }).returning({ id: gameVersions.id });
      if (build.kind !== "link") {
        await tx.insert(gameAssets).values(build.assets.map((a) => ({
          versionId: v!.id, path: a.path, storageKey: a.storageKey, contentType: a.contentType, contentEncoding: a.contentEncoding, sizeBytes: a.bytes.byteLength,
        })));
      }
      await tx.update(games).set({ updatedAt: now }).where(eq(games.id, g!.id));
      await tx.insert(auditLogs).values({ actorId: actor.userId, eventId: t.eventId, action: "game.version_saved", entity: "game", entityId: g!.id,
        data: { number, kind: build.kind, bytes: build.kind === "link" ? 0 : build.totalBytes } });
      return { id: v!.id, number };
    }));
  } catch (err) {
    await Promise.all(written.map((k) => store.delete(k).catch(() => undefined)));
    throw err;
  }
}

export async function finalizeGame(db: Db, actor: Actor, teamId: string, raw: unknown, now = new Date()) {
  const t = await memberTeam(db, actor, teamId);
  const { versionId } = parse(finalizeInput, raw, "Sürüm seç.");
  return withLateAudit(db, actor, t, "finalize", () => db.transaction(async (tx) => {
    const g = await lockedGame(tx as unknown as Db, t, now);
    if (!g) throw new ValidationError("Önce bir sürüm kaydet.");
    if (g.status === "published") throw new ConflictError("Oyun zaten yayında.");
    const [v] = await tx.select({ id: gameVersions.id, number: gameVersions.number }).from(gameVersions)
      .where(and(eq(gameVersions.id, versionId), eq(gameVersions.gameId, g.id)));
    if (!v) throw new NotFoundError("Sürüm bulunamadı.");
    await tx.update(games).set({ status: "submitted", finalVersionId: v.id, submittedAt: now, updatedAt: now }).where(eq(games.id, g.id));
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId: t.eventId, action: "game.finalized", entity: "game", entityId: g.id, data: { number: v.number } });
    return { number: v.number };
  }));
}

export async function unfinalizeGame(db: Db, actor: Actor, teamId: string, now = new Date()) {
  const t = await memberTeam(db, actor, teamId);
  return withLateAudit(db, actor, t, "unfinalize", () => db.transaction(async (tx) => {
    const g = await lockedGame(tx as unknown as Db, t, now);
    if (!g || g.status === "draft") throw new ConflictError("Oyun zaten kesinleşmemiş.");
    if (g.status === "published") throw new ConflictError("Oyun yayında; geri almak için organizatöre yaz.");
    await tx.update(games).set({ status: "draft", finalVersionId: null, submittedAt: null, updatedAt: now }).where(eq(games.id, g.id));
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId: t.eventId, action: "game.unfinalized", entity: "game", entityId: g.id });
  }));
}

// ── Kapak, ekran görüntüleri, tanıtım videosu (ödev 12) ─────

const MEDIA_LABEL: Record<GameMediaKind, string> = { cover: "Kapak", screenshot: "Ekran görüntüsü", trailer: "Tanıtım videosu" };

async function mediaOf(db: Db, gameId: string) {
  return db.select({ id: gameMedia.id, kind: gameMedia.kind, contentType: gameMedia.contentType, sizeBytes: gameMedia.sizeBytes, position: gameMedia.position })
    .from(gameMedia).where(eq(gameMedia.gameId, gameId)).orderBy(asc(gameMedia.kind), asc(gameMedia.position), asc(gameMedia.createdAt));
}

/**
 * Görsel ya da video ekle. Dosya türü içerikten tanınır, konum/cihaz meta verisi silinir.
 * Kapak ve video tektir (yenisi eskisinin yerine geçer); en çok 6 ekran görüntüsü.
 */
export async function addGameMedia(db: Db, actor: Actor, teamId: string, raw: unknown, file: Uint8Array | undefined, store: BlobStore, now = new Date()) {
  const t = await memberTeam(db, actor, teamId);
  const { kind } = parse(gameMediaInput, raw, "Görsel türü seç.");
  if (!file || file.byteLength === 0) throw new ValidationError("Bir dosya seç.", { file: ["Bir dosya seç."] });
  const prepared = prepareMedia(file);
  if ("error" in prepared) throw new ValidationError("Dosya kabul edilmedi.", { file: [prepared.error] });
  if (kind === "trailer" ? prepared.kind !== "video" : prepared.kind !== "photo") {
    throw new ValidationError("Dosya kabul edilmedi.", { file: [kind === "trailer" ? "Tanıtım videosu MP4 ya da MOV olmalı." : `${MEDIA_LABEL[kind]} için JPG, PNG, WebP ya da GIF yükle.`] });
  }
  await assertGameQuota(db, t.eventId, t.id, prepared.bytes.byteLength);
  const key = `game-media/${randomToken()}`;
  await store.put(key, prepared.bytes);
  try {
    const { id, replaced } = await withLateAudit(db, actor, t, "media", () => db.transaction(async (tx) => {
      const g = await lockedGame(tx as unknown as Db, t, now);
      if (!g) throw new ConflictError("Önce oyun bilgisini kaydet.");
      if (g.status === "published") throw new ConflictError("Yayındaki oyunun görselleri değiştirilemez.");
      let replaced: string[] = [];
      let position = 0;
      if (kind === "screenshot") {
        const shots = await tx.select({ position: gameMedia.position }).from(gameMedia).where(and(eq(gameMedia.gameId, g.id), eq(gameMedia.kind, "screenshot")));
        if (shots.length >= MAX_SCREENSHOTS) throw new ConflictError(`En çok ${MAX_SCREENSHOTS} ekran görüntüsü eklenebilir; önce birini kaldır.`);
        position = Math.max(0, ...shots.map((x) => x.position + 1));
      } else {
        const old = await tx.delete(gameMedia).where(and(eq(gameMedia.gameId, g.id), eq(gameMedia.kind, kind))).returning({ storageKey: gameMedia.storageKey });
        replaced = old.map((o) => o.storageKey);
      }
      const [m] = await tx.insert(gameMedia).values({
        gameId: g.id, kind, storageKey: key, contentType: prepared.contentType, sizeBytes: prepared.bytes.byteLength, position, createdBy: actor.userId, createdAt: now,
      }).returning({ id: gameMedia.id });
      await tx.update(games).set({ updatedAt: now }).where(eq(games.id, g.id));
      await tx.insert(auditLogs).values({ actorId: actor.userId, eventId: t.eventId, action: "game.media_added", entity: "game", entityId: g.id, data: { kind } });
      return { id: m!.id, replaced };
    }));
    await Promise.all(replaced.map((k) => store.delete(k).catch(() => undefined)));
    return { id, kind };
  } catch (err) {
    await store.delete(key).catch(() => undefined);
    throw err;
  }
}

export async function removeGameMedia(db: Db, actor: Actor, teamId: string, mediaId: string, store: BlobStore, now = new Date()) {
  const t = await memberTeam(db, actor, teamId);
  if (!isUuid(mediaId)) throw new NotFoundError("Görsel bulunamadı.");
  const key = await withLateAudit(db, actor, t, "media", () => db.transaction(async (tx) => {
    const g = await lockedGame(tx as unknown as Db, t, now);
    if (!g) throw new NotFoundError("Görsel bulunamadı.");
    if (g.status === "published") throw new ConflictError("Yayındaki oyunun görselleri değiştirilemez.");
    const [m] = await tx.delete(gameMedia).where(and(eq(gameMedia.id, mediaId), eq(gameMedia.gameId, g.id))).returning({ storageKey: gameMedia.storageKey, kind: gameMedia.kind });
    if (!m) throw new NotFoundError("Görsel bulunamadı.");
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId: t.eventId, action: "game.media_removed", entity: "game", entityId: g.id, data: { kind: m.kind } });
    return m.storageKey;
  }));
  await store.delete(key).catch(() => undefined);
}

/** "Ayşe Kaya" → "Ayşe K." Herkese açık sayfada soyadı kısaltılır. */
export function shortName(full: string) {
  const parts = full.trim().split(/\s+/);
  if (parts.length < 2) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(" ")} ${parts.at(-1)!.charAt(0).toLocaleUpperCase("tr-TR")}.`;
}

/**
 * Oyun sayfası ayrıntıları: bilgi alanları, görseller ve üye görevleri. Erişim çağıran tarafta denetlenmiş olmalı.
 * Tam ad yalnızca takıma ve organizatöre; herkese açık sayfada ve jüride soyadı kısaltılır.
 */
export async function gameDetails(db: Db, gameId: string, opts: { fullNames: boolean }) {
  const [info] = await db.select({
    genre: games.genre, engine: games.engine, technologies: games.technologies, howToPlay: games.howToPlay,
    sourceUrl: games.sourceUrl, trailerUrl: games.trailerUrl, teamId: games.teamId,
  }).from(games).where(eq(games.id, gameId));
  if (!info) throw new NotFoundError("Oyun bulunamadı.");
  const [media, members] = await Promise.all([
    mediaOf(db, gameId),
    db.select({ fullName: users.fullName, gameRole: teamMembers.gameRole })
      .from(teamMembers).innerJoin(users, eq(users.id, teamMembers.userId)).where(eq(teamMembers.teamId, info.teamId)).orderBy(asc(users.fullName)),
  ]);
  const { teamId: _teamId, ...rest } = info;
  return {
    ...rest,
    cover: media.find((m) => m.kind === "cover") ?? null,
    screenshots: media.filter((m) => m.kind === "screenshot"),
    trailer: media.find((m) => m.kind === "trailer") ?? null,
    credits: members.map((m) => ({ name: opts.fullNames ? m.fullName : shortName(m.fullName), role: m.gameRole })),
  };
}

export async function myGameSummary(db: Db, actor: Actor, eventId: string) {
  const [r] = await db.select({ teamId: teams.id, gameId: games.id, title: games.title, status: games.status })
    .from(teamMembers).innerJoin(teams, eq(teams.id, teamMembers.teamId)).leftJoin(games, eq(games.teamId, teams.id))
    .where(and(eq(teamMembers.eventId, eventId), eq(teamMembers.userId, actor.userId)));
  if (!r) return null;
  const [c] = r.gameId ? await db.select({ n: count() }).from(gameVersions).where(eq(gameVersions.gameId, r.gameId)) : [{ n: 0 }];
  return { ...r, status: r.status ?? "draft", versions: c?.n ?? 0 };
}

// ── Organizatör (FR-12.2) ──────────────────────────────────

export async function setPublished(db: Db, actor: Actor, gameId: string, publish: boolean, now = new Date()) {
  if (!isUuid(gameId)) throw new NotFoundError("Oyun bulunamadı.");
  const [g0] = await db.select({ eventId: games.eventId }).from(games).where(eq(games.id, gameId));
  if (!g0) throw new NotFoundError("Oyun bulunamadı.");
  if (!can(actor, "event.manage", { eventId: g0.eventId })) throw new ForbiddenError();
  await db.transaction(async (tx) => {
    const [g] = await tx.select().from(games).where(eq(games.id, gameId)).for("update");
    if (publish) {
      if (g!.status === "draft" || !g!.finalVersionId) throw new ConflictError("Takım oyunu kesinleştirmeden yayınlanamaz.");
      if (g!.status === "published") return;
      await tx.update(games).set({ status: "published", publishedAt: now, publishedBy: actor.userId, updatedAt: now }).where(eq(games.id, gameId));
    } else {
      if (g!.status !== "published") return;
      await tx.update(games).set({ status: "submitted", publishedAt: null, publishedBy: null, updatedAt: now }).where(eq(games.id, gameId));
    }
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId: g!.eventId, action: publish ? "game.published" : "game.unpublished", entity: "game", entityId: gameId });
  });
}

export async function listEventGames(db: Db, actor: Actor, eventId: string) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const rows = await db.select({
    teamId: teams.id, teamName: teams.name, position: teams.position,
    id: games.id, title: games.title, status: games.status, finalVersionId: games.finalVersionId, updatedAt: games.updatedAt,
  }).from(teams).leftJoin(games, eq(games.teamId, teams.id)).where(eq(teams.eventId, eventId)).orderBy(teams.position);
  const ids = rows.flatMap((r) => (r.id ? [r.id] : []));
  const counts = ids.length
    ? await db.select({ gameId: gameVersions.gameId, n: count() }).from(gameVersions).where(inArray(gameVersions.gameId, ids)).groupBy(gameVersions.gameId)
    : [];
  const finals = ids.length
    ? await db.select({ id: gameVersions.id, number: gameVersions.number }).from(gameVersions).innerJoin(games, eq(games.finalVersionId, gameVersions.id)).where(inArray(games.id, ids))
    : [];
  const nOf = new Map(counts.map((c) => [c.gameId, c.n]));
  const fOf = new Map(finals.map((f) => [f.id, f.number]));
  return rows.map((r) => ({
    ...r, versions: r.id ? (nOf.get(r.id) ?? 0) : 0, finalNumber: r.finalVersionId ? (fOf.get(r.finalVersionId) ?? null) : null,
  }));
}

// ── Oyun sayfası (SCR-14) ve oynatıcı ──────────────────────

/** Oyunu kim görebilir: yayındaysa herkes; değilse takım, organizatör, kesinleşmişse jüri. Diğerlerine 404. */
async function gameAccess(db: Db, actor: Actor | null, gameId: string) {
  if (!isUuid(gameId)) throw new NotFoundError("Oyun bulunamadı.");
  const [g] = await db.select({
    id: games.id, title: games.title, description: games.description, status: games.status, finalVersionId: games.finalVersionId,
    publishedAt: games.publishedAt, teamId: teams.id, teamName: teams.name, eventId: events.id, eventName: events.name, eventSlug: events.slug,
  }).from(games).innerJoin(teams, eq(teams.id, games.teamId)).innerJoin(events, eq(events.id, games.eventId)).where(eq(games.id, gameId));
  if (!g) throw new NotFoundError("Oyun bulunamadı.");
  const isPublic = g.status === "published";
  // Takım ve organizatör eski sürümleri de önizleyebilir; jüri yalnızca kesin sürümü görür.
  const owner = !!actor && (can(actor, "event.manage", { eventId: g.eventId }) || (await isMember(db, g.teamId, actor.userId)));
  if (!isPublic && !owner) {
    // Yetkisiz kişiye 404: taslak oyunun varlığı da sızdırılmaz.
    const jury = !!actor && g.status === "submitted" && can(actor, "jury.score", { eventId: g.eventId });
    if (!jury) throw new NotFoundError("Oyun bulunamadı.");
  }
  return { g, isPublic, owner };
}

export async function getGamePage(db: Db, actor: Actor | null, gameId: string, opts: { versionNumber?: number } = {}) {
  const { g, isPublic, owner } = await gameAccess(db, actor, gameId);
  const details = await gameDetails(db, g.id, { fullNames: owner });
  const cols = { id: gameVersions.id, number: gameVersions.number, kind: gameVersions.kind, entryPath: gameVersions.entryPath, externalUrl: gameVersions.externalUrl, playKey: gameVersions.playKey };
  if (owner && opts.versionNumber) {
    const [v] = await db.select(cols).from(gameVersions).where(and(eq(gameVersions.gameId, g.id), eq(gameVersions.number, opts.versionNumber)));
    if (v) return { ...g, ...details, version: v, preview: !isPublic || v.id !== g.finalVersionId, owner };
  }
  const [version] = g.finalVersionId
    ? await db.select(cols).from(gameVersions).where(eq(gameVersions.id, g.finalVersionId))
    : await db.select(cols).from(gameVersions).where(eq(gameVersions.gameId, g.id)).orderBy(desc(gameVersions.number)).limit(1);
  return { ...g, ...details, version: version ?? null, preview: !isPublic, owner };
}

/** Oyun görseli/videosu: oyun sayfasıyla aynı erişim kuralı. */
export async function readGameMedia(db: Db, actor: Actor | null, mediaId: string, store: BlobStore) {
  if (!isUuid(mediaId)) throw new NotFoundError("Dosya bulunamadı.");
  const [m] = await db.select({ gameId: gameMedia.gameId, storageKey: gameMedia.storageKey, contentType: gameMedia.contentType }).from(gameMedia).where(eq(gameMedia.id, mediaId));
  if (!m) throw new NotFoundError("Dosya bulunamadı.");
  const { isPublic } = await gameAccess(db, actor, m.gameId);
  const bytes = await store.get(m.storageKey);
  if (!bytes) throw new NotFoundError("Dosya bulunamadı.");
  return { bytes, contentType: m.contentType, public: isPublic };
}

/** Oyun dosyası: oynatma anahtarı bir yetenek bağlantısıdır; oturum okunmaz (AT-23). */
export async function resolvePlayAsset(db: Db, store: BlobStore, key: string, assetPath: string) {
  if (!PLAY_KEY.test(key) || !safeAssetPath(assetPath)) return null;
  const [a] = await db.select({ storageKey: gameAssets.storageKey, contentType: gameAssets.contentType, contentEncoding: gameAssets.contentEncoding })
    .from(gameAssets).innerJoin(gameVersions, eq(gameVersions.id, gameAssets.versionId))
    .where(and(eq(gameVersions.playKey, key), eq(gameAssets.path, assetPath)));
  if (!a) return null;
  const bytes = await store.get(a.storageKey);
  return bytes ? { bytes, contentType: a.contentType, contentEncoding: a.contentEncoding } : null;
}
