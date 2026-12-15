import { and, asc, eq, inArray, isNotNull, lt, ne, or, sql, sum } from "drizzle-orm";
import { z } from "zod";
import { can, type Actor } from "../auth/can";
import type { Db } from "../db/client";
import {
  applications, auditLogs, eventRoleAssignments, events, files, gameAssets, gameMedia, games, gameVersions, mediaItems, staffTasks, teams, users, workspaces,
} from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import type { BlobStore } from "../storage";
import { DEFAULT_SETTINGS, getEventSettings } from "./event-settings";
import { parse } from "./validation";

/**
 * Operasyon (ödev 16, 17, 24): çalışma alanı tahsisi, organizatörler arası görev dağılımı,
 * depolama kotası ve veri saklama politikası.
 */

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const MB = 1024 * 1024;
export const STAFF_TASK_ROLES = ["organizer", "instructor", "assistant_instructor", "jury"] as const;
export const TASK_STATUS = ["todo", "doing", "done"] as const;

async function managedEvent(db: Db, actor: Actor, eventId: string, write = true) {
  if (!isUuid(eventId)) throw new NotFoundError("Etkinlik bulunamadı.");
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const [e] = await db.select({ id: events.id, name: events.name, status: events.status }).from(events).where(eq(events.id, eventId));
  if (!e) throw new NotFoundError("Etkinlik bulunamadı.");
  if (write && e.status === "archived") throw new ConflictError("Arşivlenmiş etkinlik salt okunur.");
  return e;
}

const audit = (db: Db, actor: Actor | null, eventId: string, action: string, entityId: string | null, data?: Record<string, unknown>) =>
  db.insert(auditLogs).values({ actorId: actor?.userId ?? null, eventId, action, entity: action.split(".")[0]!, entityId, data: data ?? null });

// ── Çalışma alanları ───────────────────────────────────────

const optionalInt = (min: number, max: number, label: string) =>
  z.preprocess((v) => v ?? "", z.union([z.literal(""), z.coerce.number().int(`${label} tam sayı olmalı.`).min(min, `${label} en az ${min}.`).max(max, `${label} en çok ${max}.`)]))
    .transform((v) => (v === "" ? null : v));

export const workspaceInput = z.object({
  name: z.string().trim().min(2, "Ad en az 2 karakter.").max(60, "Ad en çok 60 karakter."),
  capacity: optionalInt(1, 200, "Kapasite"),
  note: z.string().trim().max(200, "Not en çok 200 karakter.").default(""),
});

export async function addWorkspace(db: Db, actor: Actor, eventId: string, raw: unknown) {
  await managedEvent(db, actor, eventId);
  const input = parse(workspaceInput, raw, "Çalışma alanında düzeltilmesi gereken alanlar var.");
  const [{ n }] = await db.select({ n: sql<number>`coalesce(max(${workspaces.position}), 0)::int` }).from(workspaces).where(eq(workspaces.eventId, eventId)) as [{ n: number }];
  const [w] = await db.insert(workspaces).values({ eventId, ...input, position: n + 1 }).onConflictDoNothing().returning({ id: workspaces.id });
  if (!w) throw new ValidationError("Bu adla bir çalışma alanı zaten var.", { name: ["Bu adla bir çalışma alanı zaten var."] });
  await audit(db, actor, eventId, "workspace.created", w.id);
  return w;
}

export async function deleteWorkspace(db: Db, actor: Actor, eventId: string, workspaceId: string) {
  await managedEvent(db, actor, eventId);
  if (!isUuid(workspaceId)) throw new NotFoundError("Çalışma alanı bulunamadı.");
  const gone = await db.delete(workspaces).where(and(eq(workspaces.id, workspaceId), eq(workspaces.eventId, eventId))).returning({ id: workspaces.id });
  if (!gone.length) throw new NotFoundError("Çalışma alanı bulunamadı.");
  await audit(db, actor, eventId, "workspace.deleted", workspaceId);
}

/** Takımı bir alana yerleştirir ya da boşaltır. Alan satırı kilitlenir: iki organizatör aynı anda son yeri dolduramaz. */
export async function assignWorkspace(db: Db, actor: Actor, eventId: string, teamId: string, workspaceId: string | null) {
  await managedEvent(db, actor, eventId);
  if (!isUuid(teamId) || (workspaceId && !isUuid(workspaceId))) throw new NotFoundError("Takım ya da alan bulunamadı.");
  await db.transaction(async (tx) => {
    const [t] = await tx.select({ id: teams.id, workspaceId: teams.workspaceId }).from(teams).where(and(eq(teams.id, teamId), eq(teams.eventId, eventId))).for("update");
    if (!t) throw new NotFoundError("Takım bulunamadı.");
    if (workspaceId) {
      const [w] = await tx.select().from(workspaces).where(and(eq(workspaces.id, workspaceId), eq(workspaces.eventId, eventId))).for("update");
      if (!w) throw new NotFoundError("Çalışma alanı bulunamadı.");
      if (w.capacity !== null && t.workspaceId !== w.id) {
        const [{ used }] = await tx.select({ used: sql<number>`count(*)::int` }).from(teams).where(eq(teams.workspaceId, w.id)) as [{ used: number }];
        if (used >= w.capacity) throw new ConflictError(`${w.name} dolu (${used}/${w.capacity} takım).`);
      }
    }
    await tx.update(teams).set({ workspaceId }).where(eq(teams.id, teamId));
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "team.workspace_assigned", entity: "team", entityId: teamId, data: { workspaceId } });
  });
}

/** Yeri olmayan takımları sırayla boş kapasiteye yerleştirir. Kaç takım yerleşti döner. */
export async function autoAssignWorkspaces(db: Db, actor: Actor, eventId: string) {
  await managedEvent(db, actor, eventId);
  return db.transaction(async (tx) => {
    const ws = await tx.select().from(workspaces).where(eq(workspaces.eventId, eventId)).orderBy(asc(workspaces.position)).for("update");
    if (!ws.length) throw new ConflictError("Önce bir çalışma alanı ekle.");
    const all = await tx.select({ id: teams.id, workspaceId: teams.workspaceId }).from(teams).where(eq(teams.eventId, eventId)).orderBy(asc(teams.position));
    const used = new Map(ws.map((w) => [w.id, all.filter((t) => t.workspaceId === w.id).length]));
    let placed = 0;
    for (const t of all.filter((x) => !x.workspaceId)) {
      const w = ws.find((x) => x.capacity === null || used.get(x.id)! < x.capacity);
      if (!w) break;
      await tx.update(teams).set({ workspaceId: w.id }).where(eq(teams.id, t.id));
      used.set(w.id, used.get(w.id)! + 1);
      placed++;
    }
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "team.workspace_auto", entity: "event", entityId: eventId, data: { placed } });
    return { placed, left: all.filter((x) => !x.workspaceId).length - placed };
  });
}

/** Takım üssünde gösterilen yer. */
export async function teamWorkspace(db: Db, teamId: string) {
  if (!isUuid(teamId)) return null;
  const [w] = await db.select({ name: workspaces.name, note: workspaces.note }).from(teams).innerJoin(workspaces, eq(workspaces.id, teams.workspaceId)).where(eq(teams.id, teamId));
  return w ?? null;
}

// ── Ekip görevleri ─────────────────────────────────────────

export const staffTaskInput = z.object({
  title: z.string().trim().min(3, "Görev en az 3 karakter.").max(120, "Görev en çok 120 karakter."),
  note: z.string().trim().max(500, "Not en çok 500 karakter.").default(""),
  assigneeId: z.string().trim().optional().nullable().transform((v) => v || null).refine((v) => v === null || isUuid(v), "Kişi seç."),
  dueAt: z.string().trim().optional().nullable().transform((v, ctx) => {
    if (!v) return null;
    // datetime-local değeri Türkiye saatidir.
    const d = new Date(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) ? `${v}:00+03:00` : v);
    if (Number.isNaN(d.getTime())) { ctx.addIssue({ code: "custom", message: "Geçerli bir tarih gir." }); return z.NEVER; }
    return d;
  }),
});
const statusInput = z.object({ status: z.enum(TASK_STATUS, "Durum seç.") });

async function assertStaff(db: Db, eventId: string, userId: string) {
  const [r] = await db.select({ u: eventRoleAssignments.userId }).from(eventRoleAssignments)
    .where(and(eq(eventRoleAssignments.eventId, eventId), eq(eventRoleAssignments.userId, userId), inArray(eventRoleAssignments.role, [...STAFF_TASK_ROLES]))).limit(1);
  if (!r) throw new ValidationError("Görev yalnızca bu etkinliğin ekibine atanabilir.", { assigneeId: ["Görev yalnızca bu etkinliğin ekibine atanabilir."] });
}

export async function createStaffTask(db: Db, actor: Actor, eventId: string, raw: unknown) {
  await managedEvent(db, actor, eventId);
  const input = parse(staffTaskInput, raw, "Görevde düzeltilmesi gereken alanlar var.");
  if (input.assigneeId) await assertStaff(db, eventId, input.assigneeId);
  const [t] = await db.insert(staffTasks).values({ eventId, ...input, createdBy: actor.userId }).returning({ id: staffTasks.id });
  await audit(db, actor, eventId, "staff_task.created", t!.id, { assigned: !!input.assigneeId });
  return t!;
}

/** Durumu organizatör ya da görevin sahibi değiştirir. */
export async function setStaffTaskStatus(db: Db, actor: Actor, taskId: string, raw: unknown, now = new Date()) {
  if (!isUuid(taskId)) throw new NotFoundError("Görev bulunamadı.");
  const [t] = await db.select().from(staffTasks).where(eq(staffTasks.id, taskId));
  if (!t) throw new NotFoundError("Görev bulunamadı.");
  if (!can(actor, "event.manage", { eventId: t.eventId }) && t.assigneeId !== actor.userId) throw new ForbiddenError("Bu görevi yalnızca atanan kişi ya da organizatör güncelleyebilir.");
  const { status } = parse(statusInput, raw, "Durum seç.");
  await db.update(staffTasks).set({ status, updatedAt: now }).where(eq(staffTasks.id, t.id));
  await audit(db, actor, t.eventId, "staff_task.status", t.id, { from: t.status, to: status });
  return { eventId: t.eventId, status };
}

export async function deleteStaffTask(db: Db, actor: Actor, eventId: string, taskId: string) {
  await managedEvent(db, actor, eventId);
  if (!isUuid(taskId)) throw new NotFoundError("Görev bulunamadı.");
  const gone = await db.delete(staffTasks).where(and(eq(staffTasks.id, taskId), eq(staffTasks.eventId, eventId))).returning({ id: staffTasks.id });
  if (!gone.length) throw new NotFoundError("Görev bulunamadı.");
  await audit(db, actor, eventId, "staff_task.deleted", taskId);
}

/** Panelde "Bana atanan görevler": bitmemişler önce, son tarihe göre. */
export async function myStaffTasks(db: Db, actor: Actor) {
  return db.select({ id: staffTasks.id, title: staffTasks.title, note: staffTasks.note, status: staffTasks.status, dueAt: staffTasks.dueAt, eventName: events.name })
    .from(staffTasks).innerJoin(events, eq(events.id, staffTasks.eventId))
    .where(and(eq(staffTasks.assigneeId, actor.userId), ne(events.status, "archived")))
    .orderBy(sql`${staffTasks.status} = 'done'`, sql`${staffTasks.dueAt} asc nulls last`, asc(staffTasks.createdAt)).limit(30);
}

// ── Depolama kotası (ödev 24) ──────────────────────────────

const num = (v: unknown) => Number(v ?? 0);

async function userMediaBytes(db: Db, eventId: string, userId: string) {
  const [r] = await db.select({ b: sum(mediaItems.sizeBytes) }).from(mediaItems).where(and(eq(mediaItems.eventId, eventId), eq(mediaItems.userId, userId)));
  return num(r?.b);
}

async function teamGameBytes(db: Db, teamId: string) {
  const [[a], [m]] = await Promise.all([
    db.select({ b: sum(gameAssets.sizeBytes) }).from(gameAssets).innerJoin(gameVersions, eq(gameVersions.id, gameAssets.versionId))
      .innerJoin(games, eq(games.id, gameVersions.gameId)).where(eq(games.teamId, teamId)),
    db.select({ b: sum(gameMedia.sizeBytes) }).from(gameMedia).innerJoin(games, eq(games.id, gameMedia.gameId)).where(eq(games.teamId, teamId)),
  ]);
  return num(a?.b) + num(m?.b);
}

const mb = (b: number) => (b / MB).toLocaleString("tr-TR", { maximumFractionDigits: 1 });

/** Kişi başı medya kotası: etkinlikteki tüm paylaşımlarının toplamı. */
export async function assertMediaQuota(db: Db, eventId: string, userId: string, adding: number) {
  const { storage } = await getEventSettings(db, eventId);
  const used = await userMediaBytes(db, eventId, userId);
  if (used + adding > storage.mediaQuotaMb * MB) {
    throw new ConflictError(`Medya kotan doluyor: ${mb(used)} / ${storage.mediaQuotaMb} MB kullanıldı. Eski bir paylaşımını kaldırıp yine dene.`);
  }
}

/** Takım başı oyun kotası: tüm sürüm dosyaları + görseller ve video. */
export async function assertGameQuota(db: Db, eventId: string, teamId: string, adding: number) {
  const { storage } = await getEventSettings(db, eventId);
  const used = await teamGameBytes(db, teamId);
  if (used + adding > storage.gameQuotaMb * MB) {
    throw new ConflictError(`Takımın depolama kotası doluyor: ${mb(used)} / ${storage.gameQuotaMb} MB. Eski bir sürümü ya da görseli kaldırmak için organizatöre yaz.`);
  }
}

/** Kontrol odası: kategori toplamları ve takım bazında oyun kullanımı. */
export async function storageUsage(db: Db, eventId: string) {
  const { storage } = await getEventSettings(db, eventId);
  const [[tr], [md], teamRows] = await Promise.all([
    db.select({ b: sum(files.sizeBytes) }).from(files).where(eq(files.eventId, eventId)),
    db.select({ b: sum(mediaItems.sizeBytes) }).from(mediaItems).where(eq(mediaItems.eventId, eventId)),
    db.select({ id: teams.id, name: teams.name }).from(teams).where(eq(teams.eventId, eventId)).orderBy(asc(teams.position)),
  ]);
  const perTeam = await Promise.all(teamRows.map(async (t) => ({ ...t, bytes: await teamGameBytes(db, t.id) })));
  const gameBytes = perTeam.reduce((a, t) => a + t.bytes, 0);
  return {
    quotas: storage,
    totals: { transcripts: num(tr?.b), media: num(md?.b), games: gameBytes },
    teams: perTeam.map((t) => ({ ...t, percent: Math.round((t.bytes / (storage.gameQuotaMb * MB)) * 100) })),
  };
}

// ── Saklama politikası (ödev 24, KVKK) ─────────────────────

const DAY = 24 * 3600_000;

/**
 * Süresi dolan veriyi siler: etkinlik bitiminden (jam sonu, yoksa başvuru kapanışı) sonra transkriptler;
 * moderasyonda reddedilen ya da gizlenen medya. Silinen sayılar denetim kaydına yazılır; kişisel veri yazılmaz.
 */
export async function purgeExpiredData(db: Db, store: BlobStore, now = new Date()) {
  const evs = await db.select({ id: events.id, jamEndsAt: events.jamEndsAt, applicationClosesAt: events.applicationClosesAt }).from(events);
  let transcripts = 0;
  let media = 0;
  for (const e of evs) {
    const { storage } = await getEventSettings(db, e.id);
    const ref = e.jamEndsAt ?? e.applicationClosesAt;
    let t = 0;
    if (ref && ref.getTime() + storage.transcriptRetentionDays * DAY < now.getTime()) {
      const rows = await db.select({ appId: applications.id, fileId: files.id, key: files.storageKey }).from(applications)
        .innerJoin(files, eq(files.id, applications.transcriptFileId)).where(and(eq(applications.eventId, e.id), isNotNull(applications.transcriptFileId)));
      if (rows.length) {
        await db.transaction(async (tx) => {
          await tx.update(applications).set({ transcriptFileId: null }).where(inArray(applications.id, rows.map((r) => r.appId)));
          await tx.delete(files).where(inArray(files.id, rows.map((r) => r.fileId)));
        });
        await Promise.all(rows.map((r) => store.delete(r.key).catch(() => undefined)));
        t = rows.length;
      }
    }
    const cutoff = new Date(now.getTime() - storage.mediaRetentionDays * DAY);
    const gone = await db.delete(mediaItems)
      .where(and(eq(mediaItems.eventId, e.id), or(eq(mediaItems.status, "rejected"), eq(mediaItems.status, "hidden")), isNotNull(mediaItems.moderatedAt), lt(mediaItems.moderatedAt, cutoff)))
      .returning({ key: mediaItems.storageKey });
    await Promise.all(gone.map((g) => store.delete(g.key).catch(() => undefined)));
    if (t || gone.length) await audit(db, null, e.id, "retention.purged", null, { transcripts: t, media: gone.length });
    transcripts += t;
    media += gone.length;
  }
  return { transcripts, media };
}

// ── Sekme verisi ───────────────────────────────────────────

export async function operationsBoard(db: Db, actor: Actor, eventId: string) {
  const e = await managedEvent(db, actor, eventId, false);
  const [ws, teamRows, tasks, staff, usage] = await Promise.all([
    db.select().from(workspaces).where(eq(workspaces.eventId, eventId)).orderBy(asc(workspaces.position)),
    db.select({ id: teams.id, name: teams.name, workspaceId: teams.workspaceId }).from(teams).where(eq(teams.eventId, eventId)).orderBy(asc(teams.position)),
    db.select({ t: staffTasks, assignee: users.fullName }).from(staffTasks).leftJoin(users, eq(users.id, staffTasks.assigneeId))
      .where(eq(staffTasks.eventId, eventId)).orderBy(sql`${staffTasks.status} = 'done'`, sql`${staffTasks.dueAt} asc nulls last`, asc(staffTasks.createdAt)),
    db.selectDistinct({ id: users.id, fullName: users.fullName }).from(eventRoleAssignments).innerJoin(users, eq(users.id, eventRoleAssignments.userId))
      .where(and(eq(eventRoleAssignments.eventId, eventId), inArray(eventRoleAssignments.role, [...STAFF_TASK_ROLES]))).orderBy(asc(users.fullName)),
    storageUsage(db, eventId),
  ]);
  return {
    event: e, readOnly: e.status === "archived",
    workspaces: ws.map((w) => ({ ...w, teams: teamRows.filter((t) => t.workspaceId === w.id) })),
    teams: teamRows, unassigned: teamRows.filter((t) => !t.workspaceId),
    tasks: tasks.map((r) => ({ ...r.t, assignee: r.assignee })),
    staff, usage,
  };
}

/** Herkese açık politika sayfası: vitrindeki etkinliğin kota ve saklama süreleri (yoksa varsayılan). */
export async function publicStoragePolicy(db: Db) {
  const [e] = await db.select({ id: events.id, name: events.name }).from(events).where(eq(events.status, "published")).orderBy(sql`${events.year} desc`).limit(1);
  const storage = e ? (await getEventSettings(db, e.id)).storage : DEFAULT_SETTINGS.storage;
  return { eventName: e?.name ?? null, ...storage };
}
