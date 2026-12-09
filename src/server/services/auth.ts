import { and, asc, eq, gt, isNull, ne, sql } from "drizzle-orm";
import type { Actor, Role } from "../auth/can";
import { dummyVerify, hashPassword, verifyPassword } from "../auth/password";
import {
  LOGIN_LOCK_MS, LOGIN_MAX_FAILURES, LOGIN_WINDOW_MS, RESET_TOKEN_TTL_MS, SESSION_TTL_MS,
} from "../auth/policy";
import { randomToken, tokenHash } from "../auth/tokens";
import type { Db } from "../db/client";
import {
  auditLogs, authThrottle, emailOutbox, eventRoleAssignments, events, oneTimeTokens, sessions, users,
} from "../db/schema";
import { AuthError, ForbiddenError, InvalidTokenError, LockedError } from "../errors";
import {
  changePasswordInput, loginInput, newPasswordInput, resetRequestInput, switchRoleInput,
  type ChangePasswordInput, type LoginInput, type NewPasswordInput,
} from "./auth.schema";
import { parse } from "./validation";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Conn = Db | Tx;

export async function loadActor(db: Conn, userId: string): Promise<Actor> {
  const roles = await db.select({ role: eventRoleAssignments.role, eventId: eventRoleAssignments.eventId })
    .from(eventRoleAssignments).where(eq(eventRoleAssignments.userId, userId)).orderBy(asc(eventRoleAssignments.createdAt));
  return { userId, roles };
}

async function createSession(db: Conn, userId: string, now: Date) {
  const raw = randomToken();
  const { roles } = await loadActor(db, userId);
  const first = roles[0];
  await db.insert(sessions).values({
    userId, tokenHash: tokenHash(raw), expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
    activeEventId: first?.eventId ?? null, activeRole: first?.role ?? null,
  });
  return raw;
}

/** Giriş. Hata mesajı kullanıcının var olup olmadığını sızdırmaz; 5 hatalı denemede 15 dk kilit. */
export async function login(db: Db, raw: LoginInput, now = new Date()) {
  const input = parse(loginInput, raw);
  const key = input.email;

  const [throttle] = await db.select().from(authThrottle).where(eq(authThrottle.key, key));
  if (throttle?.lockedUntil && throttle.lockedUntil > now) throw new LockedError();

  const [user] = await db.select().from(users).where(eq(users.email, input.email));
  let ok = false;
  if (user?.passwordHash) ok = await verifyPassword(user.passwordHash, input.password);
  else await dummyVerify(input.password);

  if (!ok || !user || !user.isActive) {
    const cutoff = new Date(now.getTime() - LOGIN_WINDOW_MS).toISOString();
    const nowIso = now.toISOString();
    const [row] = await db.insert(authThrottle).values({ key, failures: 1, windowStartedAt: now })
      .onConflictDoUpdate({
        target: authThrottle.key,
        set: {
          failures: sql`CASE WHEN ${authThrottle.windowStartedAt} < ${cutoff}::timestamptz THEN 1 ELSE ${authThrottle.failures} + 1 END`,
          windowStartedAt: sql`CASE WHEN ${authThrottle.windowStartedAt} < ${cutoff}::timestamptz THEN ${nowIso}::timestamptz ELSE ${authThrottle.windowStartedAt} END`,
          lockedUntil: null,
        },
      }).returning();
    if (row && row.failures >= LOGIN_MAX_FAILURES) {
      await db.update(authThrottle).set({ lockedUntil: new Date(now.getTime() + LOGIN_LOCK_MS) }).where(eq(authThrottle.key, key));
      await db.insert(auditLogs).values({ actorId: user?.id ?? null, action: "auth.login_failed_locked", entity: "user", entityId: user?.id ?? null });
    }
    throw new AuthError();
  }

  await db.delete(authThrottle).where(eq(authThrottle.key, key));
  const token = await createSession(db, user.id, now);
  return { token, mustChangePassword: user.mustChangePassword };
}

/** Çerezdeki ham belirteçten oturum. Süresi dolmuş veya pasif kullanıcıya ait oturum null döner. */
export async function getSession(db: Db, raw: string | undefined | null, now = new Date()) {
  if (!raw) return null;
  const [row] = await db.select({ session: sessions, user: users }).from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, tokenHash(raw)), gt(sessions.expiresAt, now)));
  if (!row || !row.user.isActive) return null;
  const actor = await loadActor(db, row.user.id);
  const roleLabels = await db.select({ role: eventRoleAssignments.role, eventId: eventRoleAssignments.eventId, eventName: events.name })
    .from(eventRoleAssignments).leftJoin(events, eq(events.id, eventRoleAssignments.eventId))
    .where(eq(eventRoleAssignments.userId, row.user.id)).orderBy(asc(eventRoleAssignments.createdAt));
  return {
    user: { id: row.user.id, email: row.user.email, fullName: row.user.fullName, mustChangePassword: row.user.mustChangePassword },
    session: { id: row.session.id, activeEventId: row.session.activeEventId, activeRole: row.session.activeRole },
    actor,
    roles: roleLabels,
  };
}
export type SessionInfo = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export async function logout(db: Db, raw: string | undefined | null) {
  if (raw) await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash(raw)));
}

/** Tek kullanımlık, süreli belirteç üretir. Ham değer yalnızca burada döner, DB'de özeti tutulur. */
export async function issueOneTimeToken(db: Conn, userId: string, purpose: "activation" | "password_reset", ttlMs: number, now = new Date()) {
  const raw = randomToken();
  await db.insert(oneTimeTokens).values({ userId, purpose, tokenHash: tokenHash(raw), expiresAt: new Date(now.getTime() + ttlMs) });
  return raw;
}

/**
 * Belirteci tüketip yeni şifreyi kaydeder ve oturum açar. Tüketim tek bir koşullu UPDATE'tir:
 * eş zamanlı iki kullanımda yalnızca biri satır alır (AT-05). Geçersiz şifre belirteci harcamaz.
 */
export async function consumeOneTimeToken(db: Db, raw: string, purpose: "activation" | "password_reset", rawPw: NewPasswordInput, now = new Date()) {
  const { password } = parse(newPasswordInput, rawPw);
  const passwordHash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const [used] = await tx.update(oneTimeTokens).set({ usedAt: now })
      .where(and(eq(oneTimeTokens.tokenHash, tokenHash(raw)), eq(oneTimeTokens.purpose, purpose), isNull(oneTimeTokens.usedAt), gt(oneTimeTokens.expiresAt, now)))
      .returning({ userId: oneTimeTokens.userId });
    if (!used) throw new InvalidTokenError();
    const [user] = await tx.select({ isActive: users.isActive }).from(users).where(eq(users.id, used.userId));
    if (!user?.isActive) throw new InvalidTokenError();
    await tx.update(users).set({ passwordHash, mustChangePassword: false }).where(eq(users.id, used.userId));
    await tx.delete(sessions).where(eq(sessions.userId, used.userId));
    await tx.insert(auditLogs).values({ actorId: used.userId, action: purpose === "activation" ? "user.activated" : "auth.password_reset", entity: "user", entityId: used.userId });
    return { token: await createSession(tx, used.userId, now) };
  });
}

/** Şifre sıfırlama isteği. Kullanıcı var olsa da olmasa da aynı sonuç (varlık sızdırılmaz). */
export async function requestPasswordReset(db: Db, raw: { email: string }, now = new Date()) {
  const { email } = parse(resetRequestInput, raw);
  const [user] = await db.select().from(users).where(eq(users.email, email));
  if (!user || !user.isActive) return;
  const token = await issueOneTimeToken(db, user.id, "password_reset", RESET_TOKEN_TTL_MS, now);
  await db.insert(emailOutbox).values({
    toAddress: user.email, template: "password_reset",
    payload: { name: user.fullName, link: `/sifre-sifirla?t=${token}` },
  });
}

export async function changePassword(db: Db, actor: Actor, sessionId: string, raw: ChangePasswordInput) {
  const input = parse(changePasswordInput, raw);
  const [user] = await db.select().from(users).where(eq(users.id, actor.userId));
  if (!user?.passwordHash || !(await verifyPassword(user.passwordHash, input.current))) throw new AuthError("Mevcut şifre hatalı.");
  const passwordHash = await hashPassword(input.password);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ passwordHash, mustChangePassword: false }).where(eq(users.id, actor.userId));
    await tx.delete(sessions).where(and(eq(sessions.userId, actor.userId), ne(sessions.id, sessionId)));
    await tx.insert(auditLogs).values({ actorId: actor.userId, action: "auth.password_changed", entity: "user", entityId: actor.userId });
  });
}

/** "Karakter seç": yalnızca kullanıcıya atanmış (etkinlik, rol) çiftine geçilebilir. */
export async function switchRole(db: Db, actor: Actor, sessionId: string, raw: { eventId: string | null; role: Role }) {
  const input = parse(switchRoleInput, raw);
  if (!actor.roles.some((r) => r.role === input.role && r.eventId === input.eventId)) throw new ForbiddenError("Bu rol sana atanmamış.");
  await db.update(sessions).set({ activeEventId: input.eventId, activeRole: input.role })
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, actor.userId)));
}

/** Formu göstermeden önce bağlantının hâlâ geçerli olup olmadığını söyler; belirteci harcamaz. */
export async function isOneTimeTokenUsable(db: Db, raw: string | undefined, purpose: "activation" | "password_reset", now = new Date()) {
  if (!raw) return false;
  const [row] = await db.select({ id: oneTimeTokens.id }).from(oneTimeTokens)
    .where(and(eq(oneTimeTokens.tokenHash, tokenHash(raw)), eq(oneTimeTokens.purpose, purpose), isNull(oneTimeTokens.usedAt), gt(oneTimeTokens.expiresAt, now)));
  return !!row;
}
