import type { roleEnum } from "../db/schema";

export type Role = (typeof roleEnum.enumValues)[number];

/** Oturumdaki kişi: global roller + etkinlik bazlı roller. */
export interface Actor {
  userId: string;
  roles: { role: Role; eventId: string | null }[];
}

export type Action =
  | "event.read_private" | "event.manage" | "event.theme.publish"
  | "application.read" | "application.review" | "application.decide"
  | "attendance.manage" | "jam.support"
  | "payout.read" | "jury.score"
  | "media.post" | "media.moderate"
  | "system.manage";

export interface Resource {
  eventId?: string;
  /** Kaynağın sahibi (ör. başvurunun veya hakedişin sahibi). */
  ownerId?: string | null;
}

const RULES: Record<Action, Role[]> = {
  "event.read_private": ["organizer", "admin"],
  "event.manage": ["organizer", "admin"],
  "event.theme.publish": ["organizer", "admin"],
  "application.read": ["organizer", "admin"],
  "application.review": ["organizer"],
  "application.decide": ["organizer", "admin"],
  "attendance.manage": ["instructor", "assistant_instructor", "organizer", "admin"],
  "jam.support": ["instructor", "assistant_instructor", "organizer", "admin"],
  "payout.read": ["organizer", "admin"],
  "jury.score": ["jury"],
  "system.manage": ["admin"],
  "media.post": ["participant", "instructor", "assistant_instructor", "jury", "organizer", "admin"],
  "media.moderate": ["organizer", "admin"],
};

/** Sahibinin kendi kaydını okuyabildiği eylemler. */
const OWNER_CAN: Partial<Record<Action, true>> = { "application.read": true, "payout.read": true };

/**
 * Merkezi yetki kontrolü. Rol yalnızca ilgili etkinlikte (veya global atamada) geçerlidir:
 * bir etkinlikte organizatör olmak başka etkinliğe erişim vermez (AT-07).
 */
export function can(actor: Actor | null, action: Action, resource: Resource = {}): boolean {
  if (!actor) return false;
  if (OWNER_CAN[action] && resource.ownerId && resource.ownerId === actor.userId) return true;
  const allowed = RULES[action];
  return actor.roles.some(
    (r) => allowed.includes(r.role) && (r.eventId === null || r.eventId === resource.eventId),
  );
}
