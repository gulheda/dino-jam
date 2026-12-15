import { and, asc, count, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { can, type Actor } from "../auth/can";
import { randomToken } from "../auth/tokens";
import type { Db } from "../db/client";
import { auditLogs, eventRoleAssignments, events, mediaComments, mediaItems, mediaLikes, mediaPeople, mediaReports, mediaTags, mediaTeams, teamMembers, teams, users } from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { prepareMedia } from "../files/media";
import type { BlobStore } from "../storage";
import { commentInput, mediaInput, moderationInput, reportInput, visibilityInput } from "./media.schema";
import { assertMediaQuota } from "./operations";
import { parse } from "./validation";

/** Kişi başı 24 saatte en çok bu kadar yükleme. */
export const MEDIA_DAILY_LIMIT = 20;
/** Bu kadar farklı kişi şikâyet edince içerik moderatör bakana kadar gizlenir. */
export const AUTO_HIDE_REPORTS = 3;

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const member = (actor: Actor | null, eventId: string) => can(actor, "media.post", { eventId });
const moderator = (actor: Actor | null, eventId: string) => can(actor, "media.moderate", { eventId });

/** Yorumlarda tam ad yerine "Ayşe K." gösterilir. */
export function shortName(full: string | null) {
  if (!full) return "Silinmiş hesap";
  const parts = full.trim().split(/\s+/);
  if (parts.length === 1) return parts[0]!;
  return `${parts.slice(0, -1).join(" ")} ${parts.at(-1)!.charAt(0).toLocaleUpperCase("tr-TR")}.`;
}

/** Duvarın etkinliği: verilen slug ya da vitrindeki (yayında, en yeni yıl) etkinlik. Taslak etkinlik yalnızca moderatöre görünür. */
export async function wallEvent(db: Db, actor: Actor | null, slug?: string | null) {
  const cols = { id: events.id, slug: events.slug, name: events.name, year: events.year, status: events.status };
  const [ev] = slug
    ? await db.select(cols).from(events).where(eq(events.slug, slug))
    : await db.select(cols).from(events).where(eq(events.status, "published")).orderBy(desc(events.year)).limit(1);
  if (!ev || (ev.status === "draft" && !moderator(actor, ev.id))) throw new NotFoundError("Etkinlik bulunamadı.");
  return ev;
}

async function itemOf(db: Db, id: string) {
  if (!isUuid(id)) throw new NotFoundError("Paylaşım bulunamadı.");
  const [row] = await db.select({ m: mediaItems, eventStatus: events.status }).from(mediaItems)
    .innerJoin(events, eq(events.id, mediaItems.eventId)).where(eq(mediaItems.id, id));
  if (!row) throw new NotFoundError("Paylaşım bulunamadı.");
  return row;
}

/**
 * Onaylı ve herkese açık içerik herkese; onaylı ve etkinliğe özel içerik yalnızca etkinlik üyelerine (ödev 15);
 * diğerleri yalnızca yükleyene ve moderatöre görünür. Görmeyen için içerik yoktur (404).
 */
function visible(actor: Actor | null, m: typeof mediaItems.$inferSelect, eventStatus: string) {
  if (moderator(actor, m.eventId)) return true;
  if (eventStatus === "draft") return false;
  const own = !!actor && m.userId === actor.userId;
  if (m.status === "approved") return m.visibility === "public" || own || member(actor, m.eventId);
  return own && m.status !== "hidden";
}

/** Herkese gösterilebilir mi (önbellek, canlı duvar, arşiv). */
const isPublic = (m: { status: string; visibility: string }) => m.status === "approved" && m.visibility === "public";

/** Etiketlenebilecek kişiler (etkinlikte rolü olanlar) ve takımlar. Adlar kısaltılır. */
export async function taggable(db: Db, actor: Actor | null, eventId: string) {
  if (!member(actor, eventId)) return { people: [], teams: [] };
  const [people, teamRows, memberships] = await Promise.all([
    db.selectDistinct({ userId: users.id, fullName: users.fullName }).from(eventRoleAssignments)
      .innerJoin(users, eq(users.id, eventRoleAssignments.userId))
      .where(and(eq(eventRoleAssignments.eventId, eventId), eq(users.isActive, true))).orderBy(asc(users.fullName)),
    db.select({ id: teams.id, name: teams.name }).from(teams).where(eq(teams.eventId, eventId)).orderBy(asc(teams.position)),
    db.select({ userId: teamMembers.userId, teamName: teams.name }).from(teamMembers).innerJoin(teams, eq(teams.id, teamMembers.teamId)).where(eq(teamMembers.eventId, eventId)),
  ]);
  const teamOf = new Map(memberships.map((m) => [m.userId, m.teamName]));
  return {
    people: people.map((p) => ({ userId: p.userId, name: shortName(p.fullName), team: teamOf.get(p.userId) ?? null })),
    teams: teamRows,
  };
}

async function visibleItem(db: Db, actor: Actor | null, id: string) {
  const { m, eventStatus } = await itemOf(db, id);
  if (!visible(actor, m, eventStatus)) throw new NotFoundError("Paylaşım bulunamadı.");
  return { m, eventStatus };
}

// ── Yükleme ───────────────────────────────────────────────

export async function uploadMedia(db: Db, actor: Actor, eventId: string, raw: unknown, file: Uint8Array | undefined, store: BlobStore, now = new Date()) {
  if (!member(actor, eventId)) throw new ForbiddenError("Bu etkinliğin duvarına paylaşım yapamazsın.");
  const [ev] = await db.select({ status: events.status }).from(events).where(eq(events.id, eventId));
  if (!ev) throw new NotFoundError("Etkinlik bulunamadı.");
  if (ev.status !== "published") throw new ConflictError("Bu etkinliğin medya duvarı paylaşıma kapalı.");
  const input = parse(mediaInput, raw, "Paylaşımda düzeltilmesi gereken alanlar var.");
  if (!file || file.byteLength === 0) throw new ValidationError("Bir fotoğraf ya da video seç.", { file: ["Bir fotoğraf ya da video seç."] });
  const prepared = prepareMedia(file);
  if ("error" in prepared) throw new ValidationError("Dosya kabul edilmedi.", { file: [prepared.error] });
  // Yalnızca bu etkinlikteki kişi ve takımlar etiketlenebilir.
  const people = [...new Set(input.people)];
  const teamIds = [...new Set(input.teams)];
  if (people.length) {
    const ok = await db.selectDistinct({ u: eventRoleAssignments.userId }).from(eventRoleAssignments)
      .where(and(eq(eventRoleAssignments.eventId, eventId), inArray(eventRoleAssignments.userId, people)));
    if (ok.length !== people.length) throw new ValidationError("Etiket kabul edilmedi.", { people: ["Yalnızca bu etkinlikteki kişileri etiketleyebilirsin."] });
  }
  if (teamIds.length) {
    const ok = await db.select({ id: teams.id }).from(teams).where(and(eq(teams.eventId, eventId), inArray(teams.id, teamIds)));
    if (ok.length !== teamIds.length) throw new ValidationError("Etiket kabul edilmedi.", { teams: ["Yalnızca bu etkinliğin takımlarını etiketleyebilirsin."] });
  }

  await assertMediaQuota(db, eventId, actor.userId, prepared.bytes.byteLength);

  const [recent] = await db.select({ n: count() }).from(mediaItems)
    .where(and(eq(mediaItems.userId, actor.userId), gte(mediaItems.createdAt, new Date(now.getTime() - 24 * 3600_000))));
  if ((recent?.n ?? 0) >= MEDIA_DAILY_LIMIT) throw new ConflictError(`Bir günde en çok ${MEDIA_DAILY_LIMIT} paylaşım yapabilirsin. Yarın yine dene.`);

  const direct = moderator(actor, eventId);
  const key = `media/${randomToken()}`;
  await store.put(key, prepared.bytes);
  try {
    return await db.transaction(async (tx) => {
      const [m] = await tx.insert(mediaItems).values({
        eventId, userId: actor.userId, kind: prepared.kind, storageKey: key, contentType: prepared.contentType,
        sizeBytes: prepared.bytes.byteLength, caption: input.caption, album: input.album, visibility: input.visibility,
        status: direct ? "approved" : "pending", moderatedBy: direct ? actor.userId : null, moderatedAt: direct ? now : null, createdAt: now,
      }).returning({ id: mediaItems.id, status: mediaItems.status });
      if (input.tags.length) await tx.insert(mediaTags).values(input.tags.map((tag) => ({ mediaId: m!.id, tag })));
      if (people.length) await tx.insert(mediaPeople).values(people.map((userId) => ({ mediaId: m!.id, userId, taggedBy: actor.userId })));
      if (teamIds.length) await tx.insert(mediaTeams).values(teamIds.map((teamId) => ({ mediaId: m!.id, teamId })));
      await tx.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "media.uploaded", entity: "media_item", entityId: m!.id,
        data: { kind: prepared.kind, status: m!.status, visibility: input.visibility, people: people.length, teams: teamIds.length } });
      return m!;
    });
  } catch (err) {
    await store.delete(key).catch(() => undefined);
    throw err;
  }
}

/** Yükleyen kendi paylaşımını her zaman kaldırabilir; moderatör de kaldırabilir. */
export async function deleteMedia(db: Db, actor: Actor, id: string, store: BlobStore) {
  const { m } = await itemOf(db, id);
  const own = m.userId === actor.userId;
  if (!own && !moderator(actor, m.eventId)) throw new NotFoundError("Paylaşım bulunamadı.");
  await db.delete(mediaItems).where(eq(mediaItems.id, m.id));
  await store.delete(m.storageKey).catch(() => undefined);
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId: m.eventId, action: "media.deleted", entity: "media_item", entityId: m.id, data: { by: own ? "owner" : "moderator" } });
  return { eventId: m.eventId };
}

// ── Duvar ─────────────────────────────────────────────────

type WallFilter = { album?: string | null; tag?: string | null; teamId?: string | null; mine?: boolean; limit?: number };

async function decorate(db: Db, actor: Actor | null, rows: (typeof mediaItems.$inferSelect)[]) {
  const ids = rows.map((r) => r.id);
  if (ids.length === 0) return [];
  // Kişi etiketleri yalnızca etkinlik üyelerine gösterilir; takım adları herkese açıktır.
  const showPeople = rows.length > 0 && member(actor, rows[0]!.eventId);
  const [likes, mine, comments, tags, teamTags, peopleTags] = await Promise.all([
    db.select({ id: mediaLikes.mediaId, n: count() }).from(mediaLikes).where(inArray(mediaLikes.mediaId, ids)).groupBy(mediaLikes.mediaId),
    actor ? db.select({ id: mediaLikes.mediaId }).from(mediaLikes).where(and(inArray(mediaLikes.mediaId, ids), eq(mediaLikes.userId, actor.userId))) : Promise.resolve([]),
    db.select({ id: mediaComments.mediaId, n: count() }).from(mediaComments).where(and(inArray(mediaComments.mediaId, ids), eq(mediaComments.hidden, false))).groupBy(mediaComments.mediaId),
    db.select().from(mediaTags).where(inArray(mediaTags.mediaId, ids)).orderBy(asc(mediaTags.tag)),
    db.select({ mediaId: mediaTeams.mediaId, id: teams.id, name: teams.name }).from(mediaTeams).innerJoin(teams, eq(teams.id, mediaTeams.teamId))
      .where(inArray(mediaTeams.mediaId, ids)).orderBy(asc(teams.position)),
    showPeople
      ? db.select({ mediaId: mediaPeople.mediaId, userId: mediaPeople.userId, fullName: users.fullName }).from(mediaPeople).innerJoin(users, eq(users.id, mediaPeople.userId))
        .where(inArray(mediaPeople.mediaId, ids)).orderBy(asc(users.fullName))
      : Promise.resolve([]),
  ]);
  const likeN = new Map(likes.map((l) => [l.id, l.n]));
  const liked = new Set(mine.map((l) => l.id));
  const commentN = new Map(comments.map((c) => [c.id, c.n]));
  return rows.map((r) => ({
    id: r.id, kind: r.kind, contentType: r.contentType, caption: r.caption, album: r.album, status: r.status, createdAt: r.createdAt,
    tags: tags.filter((t) => t.mediaId === r.id).map((t) => t.tag),
    visibility: r.visibility,
    teams: teamTags.filter((t) => t.mediaId === r.id).map(({ id, name }) => ({ id, name })),
    people: peopleTags.filter((t) => t.mediaId === r.id).map((t) => ({ userId: t.userId, name: shortName(t.fullName), me: !!actor && t.userId === actor.userId })),
    likes: likeN.get(r.id) ?? 0, liked: liked.has(r.id), comments: commentN.get(r.id) ?? 0,
    mine: !!actor && r.userId === actor.userId,
  }));
}

/** SCR-17 duvarı: onaylı içerik + izleyenin kendi bekleyenleri. Yükleyenin adı duvarda yoktur. */
export async function mediaWall(db: Db, actor: Actor | null, eventId: string, filter: WallFilter = {}) {
  const isMember = member(actor, eventId);
  // Üye olmayan yalnızca herkese açık onaylı içeriği görür (ödev 15).
  const approved = isMember ? eq(mediaItems.status, "approved") : and(eq(mediaItems.status, "approved"), eq(mediaItems.visibility, "public"))!;
  const own = actor ? and(eq(mediaItems.userId, actor.userId), inArray(mediaItems.status, ["pending", "rejected"])) : undefined;
  const conds = [eq(mediaItems.eventId, eventId), own ? or(approved, own)! : approved];
  if (filter.album) conds.push(eq(mediaItems.album, filter.album));
  if (filter.tag) conds.push(sql`exists (select 1 from ${mediaTags} where ${mediaTags.mediaId} = ${mediaItems.id} and ${mediaTags.tag} = ${filter.tag})`);
  if (filter.teamId && isUuid(filter.teamId)) conds.push(sql`exists (select 1 from ${mediaTeams} where ${mediaTeams.mediaId} = ${mediaItems.id} and ${mediaTeams.teamId} = ${filter.teamId})`);
  if (filter.mine && actor) conds.push(sql`exists (select 1 from ${mediaPeople} where ${mediaPeople.mediaId} = ${mediaItems.id} and ${mediaPeople.userId} = ${actor.userId})`);
  const [rows, albums, tags] = await Promise.all([
    db.select().from(mediaItems).where(and(...conds)).orderBy(desc(mediaItems.createdAt)).limit(Math.min(filter.limit ?? 60, 120)),
    db.selectDistinct({ album: mediaItems.album }).from(mediaItems)
      .where(and(eq(mediaItems.eventId, eventId), approved, sql`${mediaItems.album} is not null`)).orderBy(asc(mediaItems.album)),
    db.select({ tag: mediaTags.tag, n: count() }).from(mediaTags).innerJoin(mediaItems, eq(mediaItems.id, mediaTags.mediaId))
      .where(and(eq(mediaItems.eventId, eventId), approved)).groupBy(mediaTags.tag).orderBy(desc(count()), asc(mediaTags.tag)).limit(12),
  ]);
  const teamChips = await db.selectDistinct({ id: teams.id, name: teams.name, position: teams.position }).from(mediaTeams)
    .innerJoin(teams, eq(teams.id, mediaTeams.teamId)).innerJoin(mediaItems, eq(mediaItems.id, mediaTeams.mediaId))
    .where(and(eq(mediaItems.eventId, eventId), approved)).orderBy(asc(teams.position));
  return {
    items: await decorate(db, actor, rows),
    albums: albums.map((a) => a.album!).filter(Boolean),
    tags: tags.map((t) => t.tag),
    teams: teamChips.map(({ id, name }) => ({ id, name })),
    canPost: isMember, canModerate: moderator(actor, eventId),
  };
}

/** Canlı duvar (arcade ekranı): yalnızca onaylı içerik; kişi bilgisi yok. */
export async function liveWall(db: Db, eventId: string, limit = 40) {
  const rows = await db.select({ id: mediaItems.id, kind: mediaItems.kind, caption: mediaItems.caption, album: mediaItems.album, moderatedAt: mediaItems.moderatedAt })
    .from(mediaItems).where(and(eq(mediaItems.eventId, eventId), eq(mediaItems.status, "approved"), eq(mediaItems.visibility, "public")))
    .orderBy(desc(mediaItems.moderatedAt), desc(mediaItems.createdAt)).limit(limit);
  const ids = rows.map((r) => r.id);
  const [tags, likes] = ids.length ? await Promise.all([
    db.select().from(mediaTags).where(inArray(mediaTags.mediaId, ids)),
    db.select({ id: mediaLikes.mediaId, n: count() }).from(mediaLikes).where(inArray(mediaLikes.mediaId, ids)).groupBy(mediaLikes.mediaId),
  ]) : [[], []];
  const likeN = new Map(likes.map((l) => [l.id, l.n]));
  return rows.map((r) => ({ id: r.id, kind: r.kind, caption: r.caption, album: r.album, tags: tags.filter((t) => t.mediaId === r.id).map((t) => t.tag), likes: likeN.get(r.id) ?? 0 }));
}

/** Ayrıntı: yorumlar yalnızca etkinlik üyelerine (adlar kısaltılmış); moderatör gizlenmiş yorumları da görür. */
export async function mediaDetail(db: Db, actor: Actor | null, id: string) {
  const { m } = await visibleItem(db, actor, id);
  const isMember = member(actor, m.eventId);
  const isMod = moderator(actor, m.eventId);
  const [[item], comments, [reported], [ev]] = await Promise.all([
    decorate(db, actor, [m]),
    isMember
      ? db.select({ id: mediaComments.id, body: mediaComments.body, hidden: mediaComments.hidden, createdAt: mediaComments.createdAt, userId: mediaComments.userId, fullName: users.fullName })
        .from(mediaComments).leftJoin(users, eq(users.id, mediaComments.userId))
        .where(isMod ? eq(mediaComments.mediaId, m.id) : and(eq(mediaComments.mediaId, m.id), eq(mediaComments.hidden, false)))
        .orderBy(asc(mediaComments.createdAt))
      : Promise.resolve([]),
    actor ? db.select({ u: mediaReports.userId }).from(mediaReports).where(and(eq(mediaReports.mediaId, m.id), eq(mediaReports.userId, actor.userId))) : Promise.resolve([]),
    db.select({ slug: events.slug, name: events.name }).from(events).where(eq(events.id, m.eventId)),
  ]);
  return {
    item: item!, event: ev!, reason: item!.mine || isMod ? m.reason : null,
    comments: comments.map((c) => ({ id: c.id, body: c.body, hidden: c.hidden, createdAt: c.createdAt, author: shortName(c.fullName), mine: !!actor && c.userId === actor.userId })),
    canInteract: isMember && m.status === "approved", canModerate: isMod, reported: !!reported,
    canSetVisibility: isMod || (!!actor && m.userId === actor.userId),
  };
}

// ── Etkileşim ─────────────────────────────────────────────

async function interactable(db: Db, actor: Actor, id: string) {
  const { m, eventStatus } = await visibleItem(db, actor, id);
  if (!member(actor, m.eventId)) throw new ForbiddenError("Beğeni, yorum ve şikâyet etkinlik üyelerine açık.");
  if (m.status !== "approved" || eventStatus !== "published") throw new ConflictError("Bu paylaşım etkileşime kapalı.");
  return m;
}

export async function toggleLike(db: Db, actor: Actor, id: string) {
  const m = await interactable(db, actor, id);
  const gone = await db.delete(mediaLikes).where(and(eq(mediaLikes.mediaId, m.id), eq(mediaLikes.userId, actor.userId))).returning();
  if (gone.length === 0) await db.insert(mediaLikes).values({ mediaId: m.id, userId: actor.userId }).onConflictDoNothing();
  return { liked: gone.length === 0, eventId: m.eventId };
}

export async function addComment(db: Db, actor: Actor, id: string, raw: unknown) {
  const m = await interactable(db, actor, id);
  const { body } = parse(commentInput, raw, "Yorum eksik.");
  const [c] = await db.insert(mediaComments).values({ mediaId: m.id, userId: actor.userId, body }).returning({ id: mediaComments.id });
  return { id: c!.id, eventId: m.eventId };
}

export async function setCommentHidden(db: Db, actor: Actor, commentId: string, hidden: boolean) {
  if (!isUuid(commentId)) throw new NotFoundError("Yorum bulunamadı.");
  const [row] = await db.select({ c: mediaComments, eventId: mediaItems.eventId }).from(mediaComments)
    .innerJoin(mediaItems, eq(mediaItems.id, mediaComments.mediaId)).where(eq(mediaComments.id, commentId));
  if (!row) throw new NotFoundError("Yorum bulunamadı.");
  const own = row.c.userId === actor.userId;
  // Kişi kendi yorumunu gizleyebilir (geri alamaz); moderatör her ikisini yapar.
  if (!moderator(actor, row.eventId) && !(own && hidden)) throw new ForbiddenError("Yorumları moderatör yönetir.");
  await db.update(mediaComments).set({ hidden }).where(eq(mediaComments.id, commentId));
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId: row.eventId, action: hidden ? "media.comment_hidden" : "media.comment_shown", entity: "media_comment", entityId: commentId, data: { by: own ? "owner" : "moderator" } });
  return { mediaId: row.c.mediaId, eventId: row.eventId };
}

export async function reportMedia(db: Db, actor: Actor, id: string, raw: unknown, now = new Date()) {
  const m = await interactable(db, actor, id);
  if (m.userId === actor.userId) throw new ConflictError("Kendi paylaşımını şikâyet edemezsin; istersen kaldırabilirsin.");
  const { reason } = parse(reportInput, raw, "Şikâyet gerekçesi eksik.");
  return db.transaction(async (tx) => {
    const inserted = await tx.insert(mediaReports).values({ mediaId: m.id, userId: actor.userId, reason, createdAt: now }).onConflictDoNothing().returning();
    if (inserted.length === 0) throw new ConflictError("Bu paylaşımı zaten şikâyet ettin; moderatör inceleyecek.");
    const [open] = await tx.select({ n: count() }).from(mediaReports).where(and(eq(mediaReports.mediaId, m.id), isNull(mediaReports.resolvedAt)));
    const hide = (open?.n ?? 0) >= AUTO_HIDE_REPORTS;
    if (hide) {
      await tx.update(mediaItems).set({ status: "hidden", reason: "Şikâyet eşiği aşıldı; moderatör inceliyor.", moderatedAt: now, moderatedBy: null }).where(eq(mediaItems.id, m.id));
      await tx.insert(auditLogs).values({ actorId: null, eventId: m.eventId, action: "media.auto_hidden", entity: "media_item", entityId: m.id, data: { reports: open?.n ?? 0 } });
    }
    return { hidden: hide, eventId: m.eventId };
  });
}

// ── Moderasyon ────────────────────────────────────────────

export async function moderateMedia(db: Db, actor: Actor, id: string, raw: unknown, now = new Date()) {
  const { m } = await itemOf(db, id);
  if (!moderator(actor, m.eventId)) throw new ForbiddenError("Moderasyon organizatörlere açık.");
  const { decision, reason } = parse(moderationInput, raw, "Reddetme ve gizlemede gerekçe yazmalısın.");
  const status = decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "hidden";
  await db.transaction(async (tx) => {
    await tx.update(mediaItems).set({ status, reason: decision === "approve" ? null : reason, moderatedBy: actor.userId, moderatedAt: now }).where(eq(mediaItems.id, m.id));
    await tx.update(mediaReports).set({ resolvedAt: now }).where(and(eq(mediaReports.mediaId, m.id), isNull(mediaReports.resolvedAt)));
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId: m.eventId, action: "media.moderated", entity: "media_item", entityId: m.id, data: { from: m.status, to: status } });
  });
  return { status, eventId: m.eventId };
}

/** Moderasyon kuyruğu: bekleyenler, şikâyetliler ve son kararlar. Yükleyen kısaltılmış adla görünür. */
export async function moderationQueue(db: Db, actor: Actor, eventId: string) {
  if (!moderator(actor, eventId)) throw new ForbiddenError("Moderasyon organizatörlere açık.");
  const openReports = db.select({ mediaId: mediaReports.mediaId, n: count().as("n") }).from(mediaReports)
    .where(isNull(mediaReports.resolvedAt)).groupBy(mediaReports.mediaId).as("open_reports");
  const rows = await db.select({ m: mediaItems, uploader: users.fullName, reports: openReports.n }).from(mediaItems)
    .leftJoin(users, eq(users.id, mediaItems.userId))
    .leftJoin(openReports, eq(openReports.mediaId, mediaItems.id))
    .where(eq(mediaItems.eventId, eventId)).orderBy(desc(mediaItems.createdAt)).limit(300);
  const ids = rows.map((r) => r.m.id);
  const reasons = ids.length
    ? await db.select({ mediaId: mediaReports.mediaId, reason: mediaReports.reason }).from(mediaReports)
      .where(and(inArray(mediaReports.mediaId, ids), isNull(mediaReports.resolvedAt))).orderBy(asc(mediaReports.createdAt))
    : [];
  const hiddenComments = ids.length
    ? await db.select({ id: mediaComments.id, mediaId: mediaComments.mediaId, body: mediaComments.body }).from(mediaComments)
      .where(and(inArray(mediaComments.mediaId, ids), eq(mediaComments.hidden, true)))
    : [];
  const view = (r: (typeof rows)[number]) => ({
    id: r.m.id, kind: r.m.kind, caption: r.m.caption, album: r.m.album, status: r.m.status, reason: r.m.reason,
    createdAt: r.m.createdAt, moderatedAt: r.m.moderatedAt, uploader: shortName(r.uploader), sizeBytes: r.m.sizeBytes, visibility: r.m.visibility,
    reports: Number(r.reports ?? 0), reportReasons: reasons.filter((x) => x.mediaId === r.m.id).map((x) => x.reason),
  });
  const all = rows.map(view);
  const counts = { pending: 0, approved: 0, rejected: 0, hidden: 0 };
  for (const r of all) counts[r.status]++;
  return {
    pending: all.filter((r) => r.status === "pending"),
    flagged: all.filter((r) => r.status !== "pending" && r.reports > 0),
    decided: all.filter((r) => r.status !== "pending" && r.reports === 0).slice(0, 30),
    hiddenComments, counts,
  };
}

// ── Dosya ─────────────────────────────────────────────────

/** Dosya: görebilen herkes (onaylıysa anonim de); diğerlerine 404. */
export async function readMediaFile(db: Db, actor: Actor | null, id: string, store: BlobStore) {
  const { m } = await visibleItem(db, actor, id);
  const bytes = await store.get(m.storageKey);
  if (!bytes) throw new NotFoundError("Paylaşım bulunamadı.");
  return { bytes, contentType: m.contentType, kind: m.kind, public: isPublic(m) };
}

/** Arşiv sayfası için onaylı fotoğraflar (FR-18.1). */
export async function archiveMedia(db: Db, eventId: string, limit = 12) {
  return db.select({ id: mediaItems.id, kind: mediaItems.kind, caption: mediaItems.caption }).from(mediaItems)
    .where(and(eq(mediaItems.eventId, eventId), eq(mediaItems.status, "approved"), eq(mediaItems.visibility, "public"))).orderBy(desc(mediaItems.createdAt)).limit(limit);
}

// ── Görünürlük ve etiketler (ödev 15) ─────────────────────

/** Yükleyen ya da moderatör görünürlüğü değiştirir. */
export async function setMediaVisibility(db: Db, actor: Actor, id: string, raw: unknown) {
  const { m } = await visibleItem(db, actor, id);
  if (m.userId !== actor.userId && !moderator(actor, m.eventId)) throw new ForbiddenError("Görünürlüğü yalnızca paylaşan ya da moderatör değiştirebilir.");
  const { visibility } = parse(visibilityInput, raw, "Görünürlük seç.");
  if (visibility === m.visibility) return { visibility, eventId: m.eventId };
  await db.update(mediaItems).set({ visibility }).where(eq(mediaItems.id, m.id));
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId: m.eventId, action: "media.visibility_changed", entity: "media_item", entityId: m.id, data: { from: m.visibility, to: visibility } });
  return { visibility, eventId: m.eventId };
}

/** Etiketlenen kişi kendi etiketini kaldırır. */
export async function untagMe(db: Db, actor: Actor, id: string) {
  const { m } = await visibleItem(db, actor, id);
  const gone = await db.delete(mediaPeople).where(and(eq(mediaPeople.mediaId, m.id), eq(mediaPeople.userId, actor.userId))).returning();
  if (gone.length === 0) throw new NotFoundError("Bu paylaşımda etiketin yok.");
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId: m.eventId, action: "media.untagged_self", entity: "media_item", entityId: m.id });
  return { eventId: m.eventId };
}
