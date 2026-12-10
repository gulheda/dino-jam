import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { can, type Actor } from "../auth/can";
import type { Db } from "../db/client";
import { auditLogs, creativeDraws, creativeInputs, eventRoleAssignments, events, teamMembers, teams, users } from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { CREATIVE_KINDS, fieldName, type CreativeKind } from "@/lib/creative";
import { drawChests } from "@/lib/creative-draw";
import { colorValue, conceptValue, deadlineInput, hideInput as hideSchema, sentenceValue } from "./creative.schema";
import { getEventSettings } from "./event-settings";
import { parse } from "./validation";

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const isParticipant = (actor: Actor, eventId: string) => actor.roles.some((r) => r.role === "participant" && r.eventId === eventId);
const VALUE = { concept: conceptValue, color: colorValue, sentence: sentenceValue } as const;
const COUNT_KEY = { concept: "concepts", color: "colors", sentence: "sentences" } as const;

type Times = { themeRevealAt: Date | null; inputsCloseAt: Date | null; inputsDrawnAt: Date | null };

/** Son tarih: ayrı belirlenmediyse tema açıklama anı; ikisi de yoksa açık. */
export const inputsDeadline = (e: Times) => e.inputsCloseAt ?? e.themeRevealAt;
const isOpen = (e: Times, now: Date) => { const d = inputsDeadline(e); return !d || now < d; };
const chestOpen = (e: Times, now: Date) => !!e.inputsDrawnAt && (!e.themeRevealAt || now >= e.themeRevealAt);

async function eventTimes(db: Db, eventId: string) {
  if (!isUuid(eventId)) throw new NotFoundError("Etkinlik bulunamadı.");
  const [e] = await db.select({ id: events.id, name: events.name, themeRevealAt: events.themeRevealAt, inputsCloseAt: events.inputsCloseAt, inputsDrawnAt: events.inputsDrawnAt })
    .from(events).where(eq(events.id, eventId));
  if (!e) throw new NotFoundError("Etkinlik bulunamadı.");
  return e;
}

async function config(db: Db, eventId: string) {
  const c = (await getEventSettings(db, eventId)).creativeInputs;
  return { concept: c.concepts, color: c.colors, sentence: c.sentences, perTeam: c.perTeam };
}
const required = (c: Record<CreativeKind, number>) => CREATIVE_KINDS.reduce((n, k) => n + c[k], 0);

// ── Katılımcı (SCR-10) ─────────────────────────────────────

/** Kendi girdileri; başkasının girdisi hiçbir yoldan dönmez. */
export async function myInputs(db: Db, actor: Actor, eventId: string, now = new Date()) {
  if (!isParticipant(actor, eventId)) throw new ForbiddenError("Girdileri yalnızca kampın katılımcıları yazar.");
  const e = await eventTimes(db, eventId);
  const c = await config(db, eventId);
  const rows = await db.select({ kind: creativeInputs.kind, slot: creativeInputs.slot, value: creativeInputs.value, hiddenAt: creativeInputs.hiddenAt })
    .from(creativeInputs).where(and(eq(creativeInputs.eventId, eventId), eq(creativeInputs.userId, actor.userId)));
  const values: Record<string, string> = {};
  const hidden: string[] = [];
  for (const r of rows) {
    if (r.slot >= c[r.kind]) continue;
    values[fieldName(r.kind, r.slot)] = r.value;
    if (r.hiddenAt) hidden.push(fieldName(r.kind, r.slot));
  }
  const filled = Object.keys(values).filter((k) => !hidden.includes(k)).length;
  return { eventName: e.name, counts: { concept: c.concept, color: c.color, sentence: c.sentence }, values, hidden, filled, required: required(c), deadline: inputsDeadline(e), open: isOpen(e, now), serverNow: now };
}

/** Panel kartı için kısa özet. Katılımcı değilse null. */
export async function inputsProgress(db: Db, actor: Actor, eventId: string, now = new Date()) {
  if (!isParticipant(actor, eventId)) return null;
  const m = await myInputs(db, actor, eventId, now);
  return m.required === 0 ? null : { filled: m.filled, required: m.required, open: m.open, deadline: m.deadline };
}

/** Tüm alanlar tek seferde; boş alan o girdinin silinmesidir. Alan anahtarı: `concept_0`, `color_1`… */
export async function saveMyInputs(db: Db, actor: Actor, eventId: string, raw: Record<string, unknown>, now = new Date()) {
  if (!isParticipant(actor, eventId)) throw new ForbiddenError("Girdileri yalnızca kampın katılımcıları yazar.");
  const c = await config(db, eventId);
  const fields: Record<string, string[]> = {};
  const next: { kind: CreativeKind; slot: number; value: string }[] = [];
  const seen = new Set<string>();
  for (const kind of CREATIVE_KINDS) {
    for (let slot = 0; slot < c[kind]; slot++) {
      const key = fieldName(kind, slot);
      const v = typeof raw[key] === "string" ? (raw[key] as string).trim() : "";
      if (!v) continue;
      const r = VALUE[kind].safeParse(v);
      if (!r.success) { fields[key] = [r.error.issues[0]!.message]; continue; }
      const dupKey = `${kind}:${r.data.toLocaleLowerCase("tr-TR")}`;
      if (seen.has(dupKey)) { fields[key] = ["Aynı girdiyi iki kez yazdın."]; continue; }
      seen.add(dupKey);
      next.push({ kind, slot, value: r.data });
    }
  }
  if (Object.keys(fields).length) throw new ValidationError("Girdilerde düzeltilmesi gereken alanlar var.", fields);

  await db.transaction(async (tx) => {
    // Son tarih kilitli satırla okunur: kapanış anında yarışan kayıt geçmez.
    const [e] = await tx.select({ themeRevealAt: events.themeRevealAt, inputsCloseAt: events.inputsCloseAt, inputsDrawnAt: events.inputsDrawnAt }).from(events).where(eq(events.id, eventId)).for("share");
    if (!e) throw new NotFoundError("Etkinlik bulunamadı.");
    if (!isOpen(e, now) || e.inputsDrawnAt) throw new ConflictError("Girdi süresi doldu; sandık kilitlendi.");
    const mine = and(eq(creativeInputs.eventId, eventId), eq(creativeInputs.userId, actor.userId));
    const existing = await tx.select({ id: creativeInputs.id, kind: creativeInputs.kind, slot: creativeInputs.slot, value: creativeInputs.value, hiddenAt: creativeInputs.hiddenAt }).from(creativeInputs).where(mine);
    const keep = new Set(next.map((n) => fieldName(n.kind, n.slot)));
    const drop = existing.filter((x) => !keep.has(fieldName(x.kind, x.slot))).map((x) => x.id);
    if (drop.length) await tx.delete(creativeInputs).where(inArray(creativeInputs.id, drop));
    for (const n of next) {
      const old = existing.find((x) => x.kind === n.kind && x.slot === n.slot);
      if (old?.value === n.value) continue;
      // Değişen girdi yeniden moderasyona düşer: gizleme kaldırılır.
      await tx.insert(creativeInputs).values({ eventId, userId: actor.userId, ...n })
        .onConflictDoUpdate({ target: [creativeInputs.eventId, creativeInputs.userId, creativeInputs.kind, creativeInputs.slot], set: { value: n.value, updatedAt: now, hiddenAt: null, hiddenBy: null, hiddenReason: null } });
    }
  });
  return { filled: next.length, required: required(c) };
}

// ── Organizatör ────────────────────────────────────────────

export async function setInputsDeadline(db: Db, actor: Actor, eventId: string, raw: unknown) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const { closesAt } = parse(deadlineInput, raw, "Son tarihte düzeltilmesi gereken alan var.");
  await db.transaction(async (tx) => {
    const [e] = await tx.select({ themeRevealAt: events.themeRevealAt, inputsDrawnAt: events.inputsDrawnAt }).from(events).where(eq(events.id, eventId)).for("update");
    if (!e) throw new NotFoundError("Etkinlik bulunamadı.");
    if (e.inputsDrawnAt) throw new ConflictError("Sandıklar dolduruldu; son tarih değiştirilemez.");
    if (closesAt && e.themeRevealAt && closesAt > e.themeRevealAt) throw new ValidationError("Son tarih geçersiz.", { closesAt: ["Girdiler tema açıklanmadan önce kapanmalı."] });
    await tx.update(events).set({ inputsCloseAt: closesAt }).where(eq(events.id, eventId));
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "creative.deadline_set", entity: "event", entityId: eventId, data: { closesAt: closesAt?.toISOString() ?? null } });
  });
}

/** Moderasyon görünümü: havuz, yazanlar, tamamlanma ve dağıtım. */
export async function inputPool(db: Db, actor: Actor, eventId: string, now = new Date()) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const e = await eventTimes(db, eventId);
  const c = await config(db, eventId);
  const [inputs, participants, draws] = await Promise.all([
    db.select({ id: creativeInputs.id, kind: creativeInputs.kind, slot: creativeInputs.slot, value: creativeInputs.value, userId: creativeInputs.userId, authorName: users.fullName, hiddenAt: creativeInputs.hiddenAt, hiddenReason: creativeInputs.hiddenReason })
      .from(creativeInputs).innerJoin(users, eq(users.id, creativeInputs.userId)).where(eq(creativeInputs.eventId, eventId))
      .orderBy(asc(creativeInputs.kind), asc(users.fullName), asc(creativeInputs.slot)),
    db.selectDistinct({ userId: users.id, fullName: users.fullName }).from(eventRoleAssignments).innerJoin(users, eq(users.id, eventRoleAssignments.userId))
      .where(and(eq(eventRoleAssignments.eventId, eventId), eq(eventRoleAssignments.role, "participant"))).orderBy(asc(users.fullName)),
    db.select({ teamId: teams.id, teamName: teams.name, inputId: creativeDraws.inputId, position: creativeDraws.position })
      .from(creativeDraws).innerJoin(teams, eq(teams.id, creativeDraws.teamId)).where(eq(creativeDraws.eventId, eventId)).orderBy(asc(teams.position), asc(creativeDraws.position)),
  ]);
  const live = inputs.filter((i) => !i.hiddenAt && i.slot < c[i.kind]);
  const req = required(c);
  const perUser = new Map<string, number>();
  for (const i of live) perUser.set(i.userId, (perUser.get(i.userId) ?? 0) + 1);
  const byId = new Map(inputs.map((i) => [i.id, i]));
  const chests = new Map<string, { teamId: string; teamName: string; items: { kind: CreativeKind; value: string; hidden: boolean }[] }>();
  for (const d of draws) {
    const ch = chests.get(d.teamId) ?? { teamId: d.teamId, teamName: d.teamName, items: [] };
    const i = byId.get(d.inputId)!;
    ch.items.push({ kind: i.kind, value: i.value, hidden: !!i.hiddenAt });
    chests.set(d.teamId, ch);
  }
  return {
    deadline: inputsDeadline(e), inputsCloseAt: e.inputsCloseAt, themeRevealAt: e.themeRevealAt, open: isOpen(e, now),
    drawnAt: e.inputsDrawnAt, locked: !!e.themeRevealAt && now >= e.themeRevealAt, perTeam: c.perTeam, required: req,
    inputs: inputs.map((i) => ({ ...i, outOfRange: i.slot >= c[i.kind] })),
    participants: participants.map((p) => ({ ...p, filled: perUser.get(p.userId) ?? 0 })),
    complete: participants.filter((p) => (perUser.get(p.userId) ?? 0) >= req).length,
    chests: [...chests.values()],
  };
}

export async function hideInput(db: Db, actor: Actor, inputId: string, raw: unknown, now = new Date()) {
  if (!isUuid(inputId)) throw new NotFoundError("Girdi bulunamadı.");
  const [i] = await db.select({ id: creativeInputs.id, eventId: creativeInputs.eventId }).from(creativeInputs).where(eq(creativeInputs.id, inputId));
  if (!i || !can(actor, "event.manage", { eventId: i.eventId })) throw i ? new ForbiddenError() : new NotFoundError("Girdi bulunamadı.");
  const { reason } = parse(hideSchema, raw, "Gerekçe gerekli.");
  const e = await eventTimes(db, i.eventId);
  if (chestOpen(e, now)) throw new ConflictError("Sandıklar açıldı; girdi artık gizlenemez.");
  await db.transaction(async (tx) => {
    await tx.update(creativeInputs).set({ hiddenAt: now, hiddenBy: actor.userId, hiddenReason: reason }).where(eq(creativeInputs.id, i.id));
    // Dağıtılmışsa sandıktan çıkar; organizatör yeniden dağıtabilir.
    await tx.delete(creativeDraws).where(eq(creativeDraws.inputId, i.id));
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId: i.eventId, action: "creative.input_hidden", entity: "creative_input", entityId: i.id, data: { reason } });
  });
}

/** Sandıkları doldurur. Son tarihten sonra, tema açıklanmadan önce; tekrar çağrılırsa dağıtım baştan yapılır. */
export async function drawInputs(db: Db, actor: Actor, eventId: string, now = new Date(), rng: () => number = Math.random) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const c = await config(db, eventId);
  return db.transaction(async (tx) => {
    const [e] = await tx.select({ themeRevealAt: events.themeRevealAt, inputsCloseAt: events.inputsCloseAt, inputsDrawnAt: events.inputsDrawnAt }).from(events).where(eq(events.id, eventId)).for("update");
    if (!e) throw new NotFoundError("Etkinlik bulunamadı.");
    const deadline = inputsDeadline(e);
    if (!deadline) throw new ConflictError("Önce girdi son tarihini belirle.");
    if (now < deadline) throw new ConflictError("Girdi süresi henüz dolmadı.");
    if (e.themeRevealAt && now >= e.themeRevealAt) throw new ConflictError("Tema açıklandı; sandıklar kilitli.");
    const teamRows = await tx.select({ id: teams.id }).from(teams).where(eq(teams.eventId, eventId)).orderBy(asc(teams.position));
    if (teamRows.length === 0) throw new ConflictError("Önce takımları oluştur.");
    const members = await tx.select({ teamId: teamMembers.teamId, userId: teamMembers.userId }).from(teamMembers).where(eq(teamMembers.eventId, eventId));
    const pool = (await tx.select({ id: creativeInputs.id, authorId: creativeInputs.userId, kind: creativeInputs.kind, slot: creativeInputs.slot })
      .from(creativeInputs).where(and(eq(creativeInputs.eventId, eventId), isNull(creativeInputs.hiddenAt))).orderBy(asc(creativeInputs.createdAt), asc(creativeInputs.id)))
      .filter((i) => i.slot < c[i.kind]);
    const chests = drawChests(pool, teamRows.map((t) => ({ id: t.id, memberIds: members.filter((m) => m.teamId === t.id).map((m) => m.userId) })), c.perTeam, rng);
    await tx.delete(creativeDraws).where(eq(creativeDraws.eventId, eventId));
    const rows = [...chests].flatMap(([teamId, ids]) => ids.map((inputId, position) => ({ teamId, inputId, eventId, position })));
    if (rows.length) await tx.insert(creativeDraws).values(rows);
    await tx.update(events).set({ inputsDrawnAt: now }).where(eq(events.id, eventId));
    const short = [...chests.values()].filter((ids) => ids.length < c.perTeam).length;
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "creative.drawn", entity: "event", entityId: eventId, data: { teams: teamRows.length, inputs: rows.length, short } });
    return { teams: teamRows.length, inputs: rows.length, short, pool: pool.length };
  });
}

// ── Takım sandığı (SCR-11) ─────────────────────────────────

/** Üye tema açıklanınca görür; organizatör her zaman. Yazan adı hiç dönmez. */
export async function teamChest(db: Db, actor: Actor, teamId: string, now = new Date()) {
  if (!isUuid(teamId)) throw new NotFoundError("Takım bulunamadı.");
  const [t] = await db.select({ id: teams.id, eventId: teams.eventId }).from(teams).where(eq(teams.id, teamId));
  if (!t) throw new NotFoundError("Takım bulunamadı.");
  const staff = can(actor, "event.manage", { eventId: t.eventId });
  const [m] = await db.select({ u: teamMembers.userId }).from(teamMembers).where(and(eq(teamMembers.teamId, t.id), eq(teamMembers.userId, actor.userId)));
  if (!m && !staff) throw new ForbiddenError("Bu takımın üyesi değilsin.");
  const e = await eventTimes(db, t.eventId);
  const open = chestOpen(e, now);
  if (!open && !staff) return { open: false as const, drawn: !!e.inputsDrawnAt, opensAt: e.themeRevealAt, items: [] };
  const items = await db.select({ kind: creativeInputs.kind, value: creativeInputs.value })
    .from(creativeDraws).innerJoin(creativeInputs, eq(creativeInputs.id, creativeDraws.inputId))
    .where(and(eq(creativeDraws.teamId, t.id), isNull(creativeInputs.hiddenAt))).orderBy(asc(creativeDraws.position));
  return { open, drawn: !!e.inputsDrawnAt, opensAt: e.themeRevealAt, items };
}

