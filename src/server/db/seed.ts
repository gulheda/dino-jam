import { count, eq } from "drizzle-orm";
import type { Db } from "./client";
import { announcements, eventFormFields, eventStages, eventThemes, events } from "./schema";

const day = 24 * 60 * 60 * 1000;

/** 3 örnek etkinlik: başvurusu açık, kamp/yarışma aşamasında, arşivlenmiş. Sentetik veri. */
export async function seedIfEmpty(db: Db, now = new Date()) {
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(events);
  if (n > 0) return false;
  const at = (offsetDays: number) => new Date(now.getTime() + offsetDays * day);

  const specs = [
    { slug: "dino-jam-2027", name: "DINO JAM 2027", year: 2027, status: "published" as const, base: 0,
      tagline: "Kampüste koş, oyununu yap, Teknokent'te sahnele.", glow: "#8CFF3F" },
    { slug: "dino-jam-2026", name: "DINO JAM 2026", year: 2026, status: "draft" as const, base: -40,
      tagline: "Eğitim kampı sürüyor.", glow: "#2FD4E6" },
    { slug: "dino-jam-2025", name: "DINO JAM 2025", year: 2025, status: "archived" as const, base: -400,
      tagline: "İlk jam: 18 takım, 18 oyun.", glow: "#B8683A" },
  ];

  for (const s of specs) {
    const [ev] = await db.insert(events).values({
      slug: s.slug, name: s.name, year: s.year, status: s.status, tagline: s.tagline, quota: 40,
      applicationOpensAt: at(s.base - 5), applicationClosesAt: at(s.base + 12),
      jamStartsAt: at(s.base + 45), jamEndsAt: at(s.base + 47), themeRevealAt: at(s.base + 45), jamTheme: "Gizli tema",
    }).returning();
    const [theme] = await db.insert(eventThemes).values({ eventId: ev!.id, version: 1, tokens: { "color-accent-glow": s.glow } }).returning();
    await db.update(events).set({ currentThemeId: theme!.id }).where(eqId(ev!.id));

    const stages = [
      ["1-1", "Başvuru", -5, 12], ["1-2", "Seçim ve kabul", 12, 18], ["2-1", "Eğitim kampı", 18, 38],
      ["2-2", "Yaratıcı girdiler ve takımlar", 38, 45], ["3-1", "Game Jam", 45, 47],
      ["3-2", "Teslim ve jüri", 47, 50], ["4", "Sonuçlar ve arşiv", 50, 60],
    ] as const;
    await db.insert(eventStages).values(stages.map(([code, title, a, b], i) => ({
      eventId: ev!.id, position: i + 1, code, title, startsAt: at(s.base + a), endsAt: at(s.base + b),
    })));
    if (s.status === "published") {
      await db.insert(announcements).values([
        { eventId: ev!.id, title: "Başvurular açıldı: 40 kişilik kontenjan", body: "Formu doldur, sonucu Lobi'den takip et.", publishedAt: at(-5) },
        { eventId: ev!.id, title: "Eğitmen kadrosu açıklandı", body: "Unity, Godot ve piksel sanat oturumları.", publishedAt: at(-3) },
        { eventId: ev!.id, title: "Jam finali Balıkesir Teknokent'te", body: "48 saat, tek tema, sınırsız kahve.", publishedAt: at(-1) },
      ]);
    }
  }
  await seedFormFields(db);
  return true;
}

/** 2027 başvuru formunun dinamik alanları (FR-03.4). Alan yoksa ekler; tekrar çalıştırılabilir. */
export async function seedFormFields(db: Db) {
  const [ev] = await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027"));
  if (!ev) return false;
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(eventFormFields).where(eq(eventFormFields.eventId, ev.id));
  if (n > 0) return false;
  await db.insert(eventFormFields).values([
    { eventId: ev.id, key: "laptop", label: "Kampa dizüstü bilgisayar getirebilir misin?", type: "select" as const, required: true,
      options: ["Evet", "Hayır, laboratuvar bilgisayarı gerekir"], position: 1 },
    { eventId: ev.id, key: "engine", label: "En rahat ettiğin oyun motoru", type: "select" as const, required: false,
      options: ["Unity", "Godot", "Unreal", "GameMaker", "Henüz kullanmadım"], position: 2 },
    { eventId: ev.id, key: "portfolio", label: "Portfolyo veya itch.io bağlantısı", type: "url" as const, required: false,
      help: "https:// ile başlayan bir bağlantı", position: 3 },
  ]);
  return true;
}

function eqId(id: string) { return eq(events.id, id); }
