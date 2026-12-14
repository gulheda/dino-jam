import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { Actor, Role } from "../auth/can";
import type { Db } from "../db/client";
import { auditLogs, eventRoleAssignments, users } from "../db/schema";
import { NotFoundError } from "../errors";
import { parse } from "./validation";

const opt = (max: number) => z.string().trim().max(max, `En çok ${max} karakter.`).optional().nullable().transform((v) => v || null);

export const profileInput = z.object({
  fullName: z.string().trim().min(3, "Ad soyad en az 3 karakter olmalı.").max(120, "En çok 120 karakter."),
  phone: opt(20).refine((v) => v === null || /^\+?[0-9 ]{10,16}$/.test(v), "Geçerli bir telefon numarası gir."),
  title: opt(80),
  bio: opt(400),
  publicProfile: z.boolean(),
});

/** Oturum sahibinin profili (ödev 01). Yalnızca kendi kaydı; e-posta kimliktir, buradan değişmez. */
export async function getProfile(db: Db, actor: Actor) {
  const [u] = await db.select({
    email: users.email, fullName: users.fullName, phone: users.phone, title: users.title, bio: users.bio, publicProfile: users.publicProfile,
  }).from(users).where(eq(users.id, actor.userId));
  if (!u) throw new NotFoundError("Kullanıcı bulunamadı.");
  const isStaff = actor.roles.some((r) => STAFF_ROLES.includes(r.role));
  return { ...u, isStaff };
}

export async function updateProfile(db: Db, actor: Actor, raw: z.input<typeof profileInput>) {
  const input = parse(profileInput, raw, "Profilde düzeltilmesi gereken alanlar var.");
  await db.update(users).set(input).where(eq(users.id, actor.userId));
  // Değerler (telefon, tanıtım) denetim kaydına yazılmaz; yalnızca olay.
  await db.insert(auditLogs).values({ actorId: actor.userId, action: "user.profile_updated", entity: "user", entityId: actor.userId });
}

export const STAFF_ROLES: Role[] = ["organizer", "instructor", "assistant_instructor", "jury"];
export const STAFF_LABEL: Record<string, string> = { organizer: "Organizatör", instructor: "Eğitmen", assistant_instructor: "Yardımcı eğitmen", jury: "Jüri" };

/**
 * Etkinliğin vitrinde/arşivde görünen ekibi (ödev 02, 18). Yalnızca profilini herkese açık yapan, aktif ekip üyeleri;
 * dönen alanlar ad, unvan, tanıtım ve roller. E-posta ve telefon asla dönmez.
 */
export async function eventStaff(db: Db, eventId: string) {
  const rows = await db.select({ userId: users.id, fullName: users.fullName, title: users.title, bio: users.bio, role: eventRoleAssignments.role })
    .from(eventRoleAssignments).innerJoin(users, eq(users.id, eventRoleAssignments.userId))
    .where(and(eq(eventRoleAssignments.eventId, eventId), inArray(eventRoleAssignments.role, STAFF_ROLES), eq(users.publicProfile, true), eq(users.isActive, true)))
    .orderBy(asc(users.fullName));
  const order = (r: string) => STAFF_ROLES.indexOf(r as Role);
  const byUser = new Map<string, { fullName: string; title: string | null; bio: string | null; roles: string[] }>();
  for (const r of rows) {
    const cur = byUser.get(r.userId) ?? { fullName: r.fullName, title: r.title, bio: r.bio, roles: [] };
    cur.roles.push(r.role);
    byUser.set(r.userId, cur);
  }
  // Önce en kıdemli rol (organizatör → eğitmen → yardımcı → jüri), sonra ada göre.
  return [...byUser.values()]
    .map((p) => ({ ...p, rank: Math.min(...p.roles.map(order)), roles: p.roles.sort((a, b) => order(a) - order(b)) }))
    .sort((a, b) => a.rank - b.rank || a.fullName.localeCompare(b.fullName, "tr"))
    .map(({ rank: _r, roles, ...p }) => ({ ...p, roles: roles.map((x) => STAFF_LABEL[x] ?? x) }));
}
