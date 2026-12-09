import { count } from "drizzle-orm";
import { hashPassword } from "../auth/password";
import type { Db } from "./client";
import { eventRoleAssignments, events, users } from "./schema";

/** Yerel geliştirme için her rolden bir demo hesabı. Sentetik veri; üretimde çağrılmaz. */
export const DEMO_PASSWORD = "Dino2027demo";
export const DEMO_ACCOUNTS = [
  { email: "admin@demo.dinojam.test", fullName: "Ada Admin", roles: [["admin", null]] },
  { email: "organizator@demo.dinojam.test", fullName: "Orhan Organizatör", roles: [["organizer", "dino-jam-2027"]] },
  { email: "egitmen@demo.dinojam.test", fullName: "Ece Eğitmen", roles: [["instructor", "dino-jam-2027"]] },
  { email: "juri@demo.dinojam.test", fullName: "Jale Jüri", roles: [["jury", "dino-jam-2027"], ["jury", "dino-jam-2026"]] },
  { email: "katilimci@demo.dinojam.test", fullName: "Kaan Katılımcı", roles: [["participant", "dino-jam-2027"]] },
] as const;

export async function seedDemoUsers(db: Db) {
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(users);
  if (n > 0) return false;
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const evs = await db.select({ id: events.id, slug: events.slug }).from(events);
  const eventId = (slug: string | null) => (slug ? evs.find((e) => e.slug === slug)?.id ?? null : null);
  for (const a of DEMO_ACCOUNTS) {
    const [u] = await db.insert(users).values({ email: a.email, fullName: a.fullName, passwordHash }).returning({ id: users.id });
    for (const [role, slug] of a.roles) {
      const id = eventId(slug);
      if (slug && !id) continue;
      await db.insert(eventRoleAssignments).values({ userId: u!.id, role, eventId: id });
    }
  }
  return true;
}

