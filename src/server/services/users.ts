import { asc, eq } from "drizzle-orm";
import { can, type Actor, type Role } from "../auth/can";
import type { Db } from "../db/client";
import { auditLogs, eventRoleAssignments, events, sessions, users } from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError, isUniqueViolation } from "../errors";
import { assignRoleInput } from "./auth.schema";
import { parse } from "./validation";

/** Kullanıcıyı aktif/pasif yapar. Pasifleşen kullanıcının tüm oturumları düşer. Yalnızca admin. */
export async function setUserActive(db: Db, actor: Actor, userId: string, active: boolean) {
  if (!can(actor, "system.manage")) throw new ForbiddenError();
  if (userId === actor.userId && !active) throw new ValidationError("Kendi hesabını pasifleştiremezsin.");
  await db.transaction(async (tx) => {
    const [u] = await tx.update(users).set({ isActive: active }).where(eq(users.id, userId)).returning({ id: users.id });
    if (!u) throw new NotFoundError("Kullanıcı bulunamadı.");
    if (!active) await tx.delete(sessions).where(eq(sessions.userId, userId));
    await tx.insert(auditLogs).values({ actorId: actor.userId, action: active ? "user.activated" : "user.deactivated", entity: "user", entityId: userId });
  });
}

/**
 * Rol atar. Admin her rolü atar (admin rolü yalnızca global). Etkinliğin organizatörü kendi etkinliğinde
 * organizatör/admin dışındaki rolleri atayabilir.
 */
export async function assignRole(db: Db, actor: Actor, raw: { userId: string; eventId: string | null; role: Role }) {
  const input = parse(assignRoleInput, raw);
  const isAdmin = can(actor, "system.manage");
  const isEventOrganizer = input.eventId !== null && can(actor, "event.manage", { eventId: input.eventId })
    && input.role !== "organizer" && input.role !== "admin";
  if (!isAdmin && !isEventOrganizer) throw new ForbiddenError();
  if ((input.role === "admin") !== (input.eventId === null)) throw new ValidationError("Admin rolü yalnızca global, diğer roller yalnızca bir etkinlikte atanır.");
  try {
    await db.insert(eventRoleAssignments).values(input);
  } catch (err) {
    if (isUniqueViolation(err)) throw new ConflictError("Bu rol zaten atanmış.");
    throw err;
  }
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId: input.eventId, action: "role.assigned", entity: "user", entityId: input.userId, data: { role: input.role } });
}

/** Kullanıcı listesi (SCR-30). Yalnızca admin. */
export async function listUsers(db: Db, actor: Actor) {
  if (!can(actor, "system.manage")) throw new ForbiddenError();
  const rows = await db.select({ id: users.id, email: users.email, fullName: users.fullName, isActive: users.isActive }).from(users).orderBy(asc(users.fullName));
  const roles = await db.select({ userId: eventRoleAssignments.userId, role: eventRoleAssignments.role, eventName: events.name })
    .from(eventRoleAssignments).leftJoin(events, eq(events.id, eventRoleAssignments.eventId));
  return rows.map((u) => ({ ...u, roles: roles.filter((r) => r.userId === u.id).map(({ role, eventName }) => ({ role, eventName })) }));
}
