import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "./client";
import { eventRoleAssignments, events, trainingSessions, users } from "./schema";

const INFO: Record<string, { location: string; contactEmail: string; rules: string }> = {
  "dino-jam-2027": {
    location: "Balıkesir Teknokent ve Çağış Yerleşkesi, Balıkesir",
    contactEmail: "dinojam@demo.dinojam.test",
    rules: "Takımlar 3–5 kişiden oluşur; her takımda en az bir tasarımcı bulunur.\n\nOyun jam süresi içinde sıfırdan yapılır. Hazır motor ve ücretsiz varlıklar kullanılabilir; kaynağı oyun sayfasında belirtilir.\n\nSon teslimden sonra yüklenen sürüm jüriye sunulmaz. Saygılı davranış kuralına uymayan takım yarışmadan çıkarılır.",
  },
  "dino-jam-2025": { location: "Balıkesir Üniversitesi Mühendislik Fakültesi", contactEmail: "dinojam@demo.dinojam.test", rules: "" },
};

const PROFILES: Record<string, { title: string; bio: string }> = {
  "organizator@demo.dinojam.test": { title: "Kamp koordinatörü", bio: "Takım dağılımı, program ve sponsor ilişkilerinden sorumlu." },
  "egitmen@demo.dinojam.test": { title: "Oyun geliştirici, Unity eğitmeni", bio: "Kampta Unity ile 2D platform ve piksel sanat oturumlarını anlatıyor." },
  "juri@demo.dinojam.test": { title: "Bağımsız oyun stüdyosu kurucusu", bio: "Jüride eğlence ve tema uyumu kriterlerine bakıyor." },
};

/** Demo etkinlik bilgisi ve ekip profilleri (FEAT-24). Yalnızca boş alanları doldurur; üretimde çağrılmaz. */
export async function seedProfilesDemo(db: Db) {
  let changed = false;
  for (const [slug, info] of Object.entries(INFO)) {
    const r = await db.update(events).set({ location: info.location, contactEmail: info.contactEmail, rules: info.rules || null })
      .where(and(eq(events.slug, slug), isNull(events.location))).returning({ id: events.id });
    changed ||= r.length > 0;
  }
  const staff = await db.select({ id: users.id, email: users.email }).from(users)
    .where(and(inArray(users.email, Object.keys(PROFILES)), isNull(users.title)));
  for (const u of staff) {
    await db.update(users).set({ ...PROFILES[u.email]!, publicProfile: true }).where(eq(users.id, u.id));
    changed = true;
  }
  changed = (await seedArchiveProgram(db)) || changed;
  return changed;
}

/** Arşivdeki 2025 kampının eğitim programı ve eğitmeni (SCR-19 demosu). Oturum varsa bir şey eklemez. */
async function seedArchiveProgram(db: Db) {
  const [ev] = await db.select({ id: events.id, jamStartsAt: events.jamStartsAt }).from(events).where(eq(events.slug, "dino-jam-2025"));
  const [teacher] = await db.select({ id: users.id }).from(users).where(eq(users.email, "egitmen@demo.dinojam.test"));
  if (!ev?.jamStartsAt || !teacher) return false;
  const [existing] = await db.select({ id: trainingSessions.id }).from(trainingSessions).where(eq(trainingSessions.eventId, ev.id)).limit(1);
  if (existing) return false;
  const day = 24 * 3600_000; const hour = 3600_000; const base = ev.jamStartsAt.getTime();
  await db.insert(trainingSessions).values([
    ["Unity'ye giriş: sahne, prefab, fizik", 14], ["Piksel sanat ve animasyon", 10], ["Oyun tasarımı: çekirdek döngü", 7], ["Ses ve son dokunuşlar", 3],
  ].map(([title, before]) => {
    const startsAt = new Date(base - Number(before) * day - 6 * hour);
    return { eventId: ev.id, title: String(title), startsAt, endsAt: new Date(startsAt.getTime() + 2 * hour), instructorId: teacher.id };
  }));
  await db.insert(eventRoleAssignments).values({ userId: teacher.id, eventId: ev.id, role: "instructor" }).onConflictDoNothing();
  return true;
}
