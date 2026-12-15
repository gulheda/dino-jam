import { randomBytes } from "node:crypto";
import { and, count, eq, inArray } from "drizzle-orm";
import { randomToken } from "../auth/tokens";
import { hashPassword } from "../auth/password";
import type { BlobStore } from "../storage";
import type { Db } from "./client";
import { events, gameMedia, games, teamMembers, teams, users } from "./schema";
import { pixelScene } from "./seed-media";

/** Arşivdeki 2025 oyunlarının künyesi (ödev 12 demosu). Bilgiler sentetik. */
const DETAILS: Record<string, {
  genre: string; engine: string; technologies: string; howToPlay: string; sourceUrl: string;
  crew: [string, string][]; palette: { sky: string; ground: string; sun: string; building: string };
}> = {
  "Saat Kulesi Koşusu": {
    genre: "Sonsuz koşu", engine: "Unity", technologies: "C#, Aseprite, Bfxr",
    howToPlay: "Boşluk ya da dokunma: zıpla. Aşağı ok: eğil. Saat 12'yi vurmadan Teknokent'e ulaş.",
    sourceUrl: "https://github.com/dinojam-demo/saat-kulesi-kosusu",
    crew: [["Ada Yılmaz", "Programlama, oyun döngüsü"], ["Ege Demir", "Piksel sanat, animasyon"], ["Su Kaya", "Seviye tasarımı, ses"]],
    palette: { sky: "#163A73", ground: "#3FAF4A", sun: "#F2C14E", building: "#B8683A" },
  },
  "Kütüphane Labirenti": {
    genre: "Bulmaca, keşif", engine: "Godot", technologies: "GDScript, Tiled, LibreSprite",
    howToPlay: "Ok tuşları ya da WASD ile yürü. E ile rafları incele. Fener pilin bitmeden çıkışı bul.",
    sourceUrl: "https://github.com/dinojam-demo/kutuphane-labirenti",
    crew: [["Deniz Aksoy", "Programlama, yapay zekâ"], ["Mert Şahin", "Harita ve bulmaca tasarımı"], ["Ela Çelik", "Çizim, arayüz"]],
    palette: { sky: "#0B1A3A", ground: "#7E4325", sun: "#C9D3E3", building: "#2A2F3D" },
  },
  "Dino Ritmi": {
    genre: "Ritim", engine: "Phaser", technologies: "TypeScript, Vite, LMMS",
    howToPlay: "Ok tuşlarına müzikle aynı anda bas. Seri yaptıkça Dino daha yükseğe zıplar.",
    sourceUrl: "https://github.com/dinojam-demo/dino-ritmi",
    crew: [["Can Öztürk", "Programlama, ritim motoru"], ["Nil Arslan", "Müzik ve ses efektleri"]],
    palette: { sky: "#1F4E95", ground: "#8C2F3A", sun: "#2FD4E6", building: "#D9C3A5" },
  },
};

/** Oyun künyesi, kapak, ekran görüntüleri ve ekip görevleri (FEAT-25). Kapağı olan oyuna dokunmaz; üretimde çağrılmaz. */
export async function seedGameDetailsDemo(db: Db, store: BlobStore) {
  const [ev] = await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2025"));
  if (!ev) return false;
  const rows = await db.select({ id: games.id, title: games.title, teamId: games.teamId }).from(games)
    .where(and(eq(games.eventId, ev.id), inArray(games.title, Object.keys(DETAILS))));
  let changed = false;
  let passwordHash: string | null = null;
  for (const [i, g] of rows.entries()) {
    const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(gameMedia).where(eq(gameMedia.gameId, g.id));
    if (n > 0) continue;
    const d = DETAILS[g.title]!;
    await db.update(games).set({ genre: d.genre, engine: d.engine, technologies: d.technologies, howToPlay: d.howToPlay, sourceUrl: d.sourceUrl }).where(eq(games.id, g.id));
    // Kapak + 2 ekran görüntüsü: sentetik piksel sahneler.
    for (const [k, kind] of (["cover", "screenshot", "screenshot"] as const).entries()) {
      const bytes = pixelScene({ ...d.palette, dinoX: 13 + k * 4, seed: i * 5 + k + 1 });
      const key = `game-media/${randomToken()}`;
      await store.put(key, bytes);
      await db.insert(gameMedia).values({ gameId: g.id, kind, storageKey: key, contentType: "image/png", sizeBytes: bytes.byteLength, position: kind === "cover" ? 0 : k - 1 });
    }
    // Arşiv takımlarının üyeleri: girişe kapalı sentetik hesaplar.
    const [{ m } = { m: 0 }] = await db.select({ m: count() }).from(teamMembers).where(eq(teamMembers.teamId, g.teamId));
    if (m === 0) {
      passwordHash ??= await hashPassword(randomBytes(24).toString("hex"));
      for (const [j, [fullName, gameRole]] of d.crew.entries()) {
        const [u] = await db.insert(users).values({ email: `arsiv-oyuncu${i + 1}-${j + 1}@demo.dinojam.test`, fullName, passwordHash, isActive: false })
          .onConflictDoNothing().returning({ id: users.id });
        if (u) await db.insert(teamMembers).values({ teamId: g.teamId, userId: u.id, eventId: ev.id, gameRole }).onConflictDoNothing();
      }
    }
    changed = true;
  }
  return changed;
}
