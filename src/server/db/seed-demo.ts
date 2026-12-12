import { randomBytes } from "node:crypto";
import { count, eq } from "drizzle-orm";
import { hashPassword } from "../auth/password";
import type { Db } from "./client";
import { awards, eventRoleAssignments, events, gameVersions, games, juryScores, teams, users } from "./schema";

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


/** Arşivdeki 2025 jam'inin sentetik Hall of Fame verisi (SCR-19 demosu). Takım varsa bir şey eklemez. */
const ARCHIVE_GAMES = [
  ["Piksel Bekçiler", "Saat Kulesi Koşusu", "Kampüsü saat kulesinden Teknokent'e koşarak kurtar.", [9, 8, 9, 8]],
  ["Gece Vardiyası", "Kütüphane Labirenti", "Işıklar sönmeden kayıp kitabı bul.", [8, 9, 8, 7]],
  ["Yeşil Neon", "Dino Ritmi", "Ritim tuttukça Dino daha yükseğe zıplar.", [8, 7, 9, 8]],
  ["Kayıp Commit", "Merge Çatışması", "İki takım aynı dosyayı düzenliyor: çatışmayı çöz.", [7, 8, 6, 8]],
  ["Kahve Molası", "Son 48 Saat", "Jam bitmeden oyunu teslim et, kahveyi unutma.", [7, 6, 7, 6]],
  ["Teknokent Kaşifleri", "Bina Bina", "Kampüs binalarını piksel piksel yeniden kur.", [6, 7, 7, 6]],
] as const;

export async function seedArchiveDemo(db: Db) {
  const [ev] = await db.select({ id: events.id, jamEndsAt: events.jamEndsAt }).from(events).where(eq(events.slug, "dino-jam-2025"));
  if (!ev) return false;
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(teams).where(eq(teams.eventId, ev.id));
  if (n > 0) return false;
  const end = ev.jamEndsAt ?? new Date();
  const at = (h: number) => new Date(end.getTime() + h * 3600_000);
  // Girişe kapalı sentetik jüri hesapları (parolası bilinmiyor, hesap pasif).
  const passwordHash = await hashPassword(randomBytes(24).toString("hex"));
  const jury = [];
  for (const i of [1, 2, 3]) {
    const [u] = await db.insert(users).values({ email: `arsiv-juri${i}@demo.dinojam.test`, fullName: `Arşiv Jüri ${i}`, passwordHash, isActive: false }).returning({ id: users.id });
    await db.insert(eventRoleAssignments).values({ userId: u!.id, role: "jury", eventId: ev.id });
    jury.push(u!.id);
  }
  const gameIds: string[] = [];
  for (const [i, [team, title, description, base]] of ARCHIVE_GAMES.entries()) {
    const [t] = await db.insert(teams).values({ eventId: ev.id, name: team, position: i + 1 }).returning({ id: teams.id });
    const [g] = await db.insert(games).values({ eventId: ev.id, teamId: t!.id, title, description, status: "published", submittedAt: at(-1), publishedAt: at(30) }).returning({ id: games.id });
    const [v] = await db.insert(gameVersions).values({ gameId: g!.id, number: 1, kind: "link", externalUrl: `https://oyun.dinojam.test/2025/${i + 1}`, playKey: randomBytes(16).toString("hex") }).returning({ id: gameVersions.id });
    await db.update(games).set({ finalVersionId: v!.id }).where(eq(games.id, g!.id));
    await db.insert(juryScores).values(jury.map((juryId, j) => ({
      eventId: ev.id, gameId: g!.id, juryId, status: "submitted" as const, submittedAt: at(20),
      scores: { "Eğlence": base[0] - (j === 2 ? 1 : 0), "Tema uyumu": base[1], "Görsel ve ses": base[2], "Teknik": base[3] },
    })));
    gameIds.push(g!.id);
  }
  await db.insert(awards).values([
    { eventId: ev.id, name: "Birincilik", kind: "rank" as const, rank: 1, position: 1 },
    { eventId: ev.id, name: "İkincilik", kind: "rank" as const, rank: 2, position: 2 },
    { eventId: ev.id, name: "Üçüncülük", kind: "rank" as const, rank: 3, position: 3 },
    { eventId: ev.id, name: "En iyi görsel ve ses", kind: "criterion" as const, criterion: "Görsel ve ses", position: 4 },
    { eventId: ev.id, name: "Jüri özel ödülü", kind: "special" as const, gameId: gameIds[3]!, position: 5 },
  ]);
  await db.update(events).set({ resultsRevealAt: at(48), votingClosesAt: at(47), tagline: "İlk jam: 6 takım, 6 oyun, 48 saat." }).where(eq(events.id, ev.id));
  return true;
}
