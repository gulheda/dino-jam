import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { buildTeams, type Person, type Skill } from "@/lib/team-builder";
import { can, type Actor } from "../auth/can";
import type { Db } from "../db/client";
import { auditLogs, eventRoleAssignments, events, participantSkills, teamChanges, teamMembers, teams, users } from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { getEventSettings } from "./event-settings";
import { reasonInput, skillInput } from "./teams.schema";
import { parse } from "./validation";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const isParticipant = (actor: Actor, eventId: string) => actor.roles.some((r) => r.role === "participant" && r.eventId === eventId);
const reason = (raw: unknown) => parse(reasonInput, raw, "Gerekçe gerekli.");

async function lockEvent(tx: Tx, eventId: string) {
  const [ev] = await tx.select({ id: events.id, status: events.status, jamStartsAt: events.jamStartsAt }).from(events).where(eq(events.id, eventId)).for("update");
  if (!ev) throw new NotFoundError("Etkinlik bulunamadı.");
  if (ev.status === "archived") throw new ConflictError("Arşivlenmiş etkinlikte takım değiştirilemez.");
  return ev;
}

/** Etkinliğin katılımcıları ve jam rolleri. */
async function participants(db: Db | Tx, eventId: string) {
  const rows = await db.select({ userId: users.id, fullName: users.fullName, email: users.email, skill: participantSkills.skill })
    .from(eventRoleAssignments)
    .innerJoin(users, eq(users.id, eventRoleAssignments.userId))
    .leftJoin(participantSkills, and(eq(participantSkills.eventId, eventId), eq(participantSkills.userId, users.id)))
    .where(and(eq(eventRoleAssignments.eventId, eventId), eq(eventRoleAssignments.role, "participant")))
    .orderBy(asc(users.fullName));
  return rows.map((r) => ({ ...r, skill: (r.skill ?? null) as Skill | null }));
}

function skillCounts(ps: { skill: Skill | null }[]) {
  const c = { developer: 0, designer: 0, artist: 0, audio: 0, none: 0 };
  for (const p of ps) c[p.skill ?? "none"]++;
  return c;
}

export async function setSkill(db: Db, actor: Actor, eventId: string, userId: string, raw: unknown) {
  const self = actor.userId === userId && isParticipant(actor, eventId);
  if (!self && !can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const skill = parse(skillInput, raw, "Jam rolü geçersiz.");
  if (!self) {
    const [p] = await db.select({ id: eventRoleAssignments.userId }).from(eventRoleAssignments)
      .where(and(eq(eventRoleAssignments.eventId, eventId), eq(eventRoleAssignments.userId, userId), eq(eventRoleAssignments.role, "participant")));
    if (!p) throw new NotFoundError("Katılımcı bulunamadı.");
  }
  await db.insert(participantSkills).values({ eventId, userId, skill })
    .onConflictDoUpdate({ target: [participantSkills.eventId, participantSkills.userId], set: { skill, updatedAt: new Date() } });
  if (!self) await db.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "team.skill_set", entity: "user", entityId: userId, data: { skill } });
  return skill;
}

export async function mySkill(db: Db, actor: Actor, eventId: string) {
  if (!isParticipant(actor, eventId)) throw new ForbiddenError();
  const [r] = await db.select({ skill: participantSkills.skill }).from(participantSkills)
    .where(and(eq(participantSkills.eventId, eventId), eq(participantSkills.userId, actor.userId)));
  return r?.skill ?? null;
}

/** Ön izleme: yazmaz; aynı tohumla commitTeams aynı dağıtımı kaydeder. */
export async function previewTeams(db: Db, actor: Actor, eventId: string, seed: number) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const ps = await participants(db, eventId);
  const rule = (await getEventSettings(db, eventId)).teams;
  const names = new Map(ps.map((p) => [p.userId, p.fullName]));
  const r = buildTeams(ps.map(({ userId, skill }) => ({ userId, skill })), rule, seed);
  const result = r.ok
    ? { ok: true as const, teams: r.teams.map((t) => ({ name: t.name, members: t.members.map((m) => ({ ...m, fullName: names.get(m.userId) ?? "" })) })) }
    : r;
  return { seed, rule, total: ps.length, skills: skillCounts(ps), result };
}

export async function commitTeams(db: Db, actor: Actor, eventId: string, seed: number) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  return db.transaction(async (tx) => {
    await lockEvent(tx, eventId);
    const existing = await tx.select({ id: teams.id }).from(teams).where(eq(teams.eventId, eventId)).limit(1);
    if (existing.length) throw new ConflictError("Bu etkinlikte takımlar zaten kurulmuş. Yeniden kurmak için önce sıfırla.");
    const ps = await participants(tx, eventId);
    const rule = (await getEventSettings(tx as unknown as Db, eventId)).teams;
    const r = buildTeams(ps.map(({ userId, skill }): Person => ({ userId, skill })), rule, seed);
    if (!r.ok) throw new ValidationError(r.reason);
    for (const [i, t] of r.teams.entries()) {
      const [row] = await tx.insert(teams).values({ eventId, name: t.name, position: i, createdBy: actor.userId }).returning();
      await tx.insert(teamMembers).values(t.members.map((m) => ({ teamId: row!.id, userId: m.userId, eventId })));
      await tx.insert(teamChanges).values(t.members.map((m) => ({ eventId, userId: m.userId, action: "generated" as const, toTeam: t.name, changedBy: actor.userId })));
    }
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "team.generated", entity: "event", entityId: eventId, data: { seed, teams: r.teams.length, members: ps.length } });
    return { teams: r.teams.length, members: ps.length };
  });
}

export async function resetTeams(db: Db, actor: Actor, eventId: string, rawReason: unknown, now = new Date()) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const why = reason(rawReason);
  return db.transaction(async (tx) => {
    const ev = await lockEvent(tx, eventId);
    // Görevler ve devloglar takımla birlikte silinir; jam başladıktan sonra sıfırlama kapalı.
    if (ev.jamStartsAt && now >= ev.jamStartsAt) throw new ConflictError("Jam başladı; takımlar artık sıfırlanamaz. Tek tek taşıyabilirsin.");
    const ts = await tx.select({ id: teams.id }).from(teams).where(eq(teams.eventId, eventId));
    if (!ts.length) throw new ConflictError("Sıfırlanacak takım yok.");
    await tx.delete(teams).where(eq(teams.eventId, eventId));
    await tx.insert(teamChanges).values({ eventId, action: "reset", reason: why, changedBy: actor.userId });
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "team.reset", entity: "event", entityId: eventId, data: { teams: ts.length, reason: why } });
    return ts.length;
  });
}

/** Gerekçeli taşıma; toTeamId null ise takımdan çıkarır (FR-10.3). */
export async function moveMember(db: Db, actor: Actor, eventId: string, userId: string, toTeamId: string | null, rawReason: unknown) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const why = reason(rawReason);
  if (!isUuid(userId) || (toTeamId !== null && !isUuid(toTeamId))) throw new NotFoundError("Kayıt bulunamadı.");
  return db.transaction(async (tx) => {
    await lockEvent(tx, eventId);
    const [p] = await tx.select({ id: eventRoleAssignments.userId }).from(eventRoleAssignments)
      .where(and(eq(eventRoleAssignments.eventId, eventId), eq(eventRoleAssignments.userId, userId), eq(eventRoleAssignments.role, "participant")));
    if (!p) throw new NotFoundError("Katılımcı bulunamadı.");
    const [cur] = await tx.select({ teamId: teams.id, name: teams.name }).from(teamMembers).innerJoin(teams, eq(teams.id, teamMembers.teamId))
      .where(and(eq(teamMembers.eventId, eventId), eq(teamMembers.userId, userId)));
    let to: { id: string; name: string } | null = null;
    if (toTeamId) {
      const [t] = await tx.select({ id: teams.id, name: teams.name }).from(teams).where(and(eq(teams.id, toTeamId), eq(teams.eventId, eventId)));
      if (!t) throw new NotFoundError("Takım bulunamadı.");
      if (cur?.teamId === t.id) throw new ConflictError("Katılımcı zaten bu takımda.");
      const { maxSize } = (await getEventSettings(tx as unknown as Db, eventId)).teams;
      const size = (await tx.select({ u: teamMembers.userId }).from(teamMembers).where(eq(teamMembers.teamId, t.id))).length;
      if (size >= maxSize) throw new ConflictError(`${t.name} dolu (en çok ${maxSize} kişi).`);
      to = t;
    } else if (!cur) throw new ConflictError("Katılımcı zaten takımsız.");
    if (cur) await tx.delete(teamMembers).where(and(eq(teamMembers.teamId, cur.teamId), eq(teamMembers.userId, userId)));
    if (to) await tx.insert(teamMembers).values({ teamId: to.id, userId, eventId });
    const action = !to ? "removed" as const : cur ? "moved" as const : "added" as const;
    await tx.insert(teamChanges).values({ eventId, userId, action, fromTeam: cur?.name ?? null, toTeam: to?.name ?? null, reason: why, changedBy: actor.userId });
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "team.member_moved", entity: "user", entityId: userId, data: { from: cur?.name ?? null, to: to?.name ?? null, reason: why } });
    return action;
  });
}

async function membersOf(db: Db, eventId: string, teamIds: string[]) {
  if (!teamIds.length) return [];
  return db.select({ teamId: teamMembers.teamId, userId: users.id, fullName: users.fullName, email: users.email, skill: participantSkills.skill, joinedAt: teamMembers.joinedAt })
    .from(teamMembers).innerJoin(users, eq(users.id, teamMembers.userId))
    .leftJoin(participantSkills, and(eq(participantSkills.eventId, eventId), eq(participantSkills.userId, teamMembers.userId)))
    .where(inArray(teamMembers.teamId, teamIds)).orderBy(asc(users.fullName));
}

export async function listTeams(db: Db, actor: Actor, eventId: string) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const ts = await db.select().from(teams).where(eq(teams.eventId, eventId)).orderBy(asc(teams.position));
  const ms = await membersOf(db, eventId, ts.map((t) => t.id));
  const ps = await participants(db, eventId);
  const assigned = new Set(ms.map((m) => m.userId));
  const histRows = await db.select({
    id: teamChanges.id, userId: teamChanges.userId, action: teamChanges.action, fromTeam: teamChanges.fromTeam, toTeam: teamChanges.toTeam,
    reason: teamChanges.reason, changedAt: teamChanges.changedAt, changedBy: teamChanges.changedBy,
  }).from(teamChanges).where(eq(teamChanges.eventId, eventId)).orderBy(desc(teamChanges.changedAt)).limit(200);
  const ids = [...new Set(histRows.flatMap((h) => [h.userId, h.changedBy]).filter((x): x is string => !!x))];
  const names = new Map((ids.length ? await db.select({ id: users.id, fullName: users.fullName }).from(users).where(inArray(users.id, ids)) : []).map((u) => [u.id, u.fullName]));
  return {
    rule: (await getEventSettings(db, eventId)).teams,
    skills: skillCounts(ps),
    total: ps.length,
    teams: ts.map((t) => ({ ...t, members: ms.filter((m) => m.teamId === t.id) })),
    unassigned: ps.filter((p) => !assigned.has(p.userId)),
    history: histRows.map((h) => ({ ...h, userName: h.userId ? names.get(h.userId) ?? "—" : null, changedByName: h.changedBy ? names.get(h.changedBy) ?? "—" : null })),
  };
}

/** Takım alanı: üyelik her istekte veritabanından okunur; ayrılan üye anında 403 alır (AT-12). */
export async function getTeamSpace(db: Db, actor: Actor, teamId: string) {
  if (!isUuid(teamId)) throw new NotFoundError("Takım bulunamadı.");
  const [t] = await db.select({ id: teams.id, name: teams.name, eventId: teams.eventId, eventName: events.name, createdAt: teams.createdAt })
    .from(teams).innerJoin(events, eq(events.id, teams.eventId)).where(eq(teams.id, teamId));
  if (!t) throw new NotFoundError("Takım bulunamadı.");
  if (!can(actor, "event.manage", { eventId: t.eventId })) {
    const [m] = await db.select({ u: teamMembers.userId }).from(teamMembers).where(and(eq(teamMembers.teamId, t.id), eq(teamMembers.userId, actor.userId)));
    if (!m) throw new ForbiddenError("Bu takımın üyesi değilsin.");
  }
  return { ...t, members: (await membersOf(db, t.eventId, [t.id])).map(({ email: _e, ...m }) => m) };
}

export async function myTeam(db: Db, actor: Actor, eventId: string) {
  const [r] = await db.select({ id: teams.id, name: teams.name }).from(teamMembers).innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .where(and(eq(teamMembers.eventId, eventId), eq(teamMembers.userId, actor.userId)));
  if (!r) return null;
  const ms = await membersOf(db, eventId, [r.id]);
  return { ...r, size: ms.length, members: ms.map((m) => ({ userId: m.userId, fullName: m.fullName, skill: m.skill })) };
}
