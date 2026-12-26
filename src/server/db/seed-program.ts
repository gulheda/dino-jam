import { and, eq } from "drizzle-orm";
import type { Db } from "./client";
import { announcements, eventRoleAssignments, eventSettings, eventStages, events, sessionInstructors, trainingSessions, users } from "./schema";

/**
 * 2027 etkinliğinin programı, Balıkesir Teknokent "Oyun Geliştirme Kampı + GameJam 2026" sayfasındaki yapıya göre
 * (bauntek.com.tr): iki aşama (kamp + GameJam), 16 yazılımcı + 8 tasarımcı, 2+1 kişilik takımlar, ilk 3 takıma ödül.
 * Tarihler aynı haftanın günlerine denk gelecek şekilde 2027'ye kaydırıldı. Eğitmen hesaplarının parolası yoktur, giriş yapamaz.
 * Var olan kurulumda da bir kez çalışır (canlıdaki demo veritabanı); program oturumu varsa bir şey yapmaz.
 */
const at = (s: string) => new Date(`${s}:00+03:00`);
const PLACE = "Balıkesir Teknokent Ön Kuluçka Merkezi";

export const PROGRAM_EVENT = {
  quota: 24, programmerQuota: 16, designerQuota: 8,
  location: `${PLACE}, Çağış Yerleşkesi, Altıeylül/Balıkesir`,
  applicationClosesAt: at("2027-11-29T23:59"),
  jamStartsAt: at("2027-12-18T10:00"), themeRevealAt: at("2027-12-18T10:00"), jamEndsAt: at("2027-12-20T23:59"),
  resultsRevealAt: at("2027-12-23T17:00"),
  rules: [
    "Etkinlik iki aşamadan oluşur: Oyun Geliştirme Kampı ve GameJam. Kampa 16 yazılımcı ve 8 tasarımcı öğrenci kabul edilir; kamp ve yarışma ücretsizdir.",
    "Tüm eğitimlere katılım zorunludur; çevrim içi derslere internetten katılmak yeterlidir. Kampın ilk günü tüm katılımcıların Teknokent'te olması zorunludur.",
    "GameJam'e yalnızca kamp katılımcılarından kurulan, 2 yazılımcı ve 1 tasarımcıdan oluşan 3 kişilik takımlar katılır. Tema GameJam'in ilk günü Teknokent'te açıklanır; başlangıca katılım zorunludur.",
    "Oyunlar GameJam'in son günü saat 23.59'a kadar yüklenmelidir. Takımlar oyunlarını jüri önünde tanıtır; jürinin belirlediği ilk 3 takım ödüllendirilir, kazanan takıma oyununu marketlerde yayınlaması için destek verilir.",
    "Kamp ve GameJam içeriğinde ufak değişiklikler olabilir.",
  ].join("\n\n"),
};

export const PROGRAM_STAGES: [string, string, string, string][] = [
  ["1-1", "Başvuru", "", "2027-11-29T23:59"],
  ["1-2", "Seçim ve kabul", "2027-11-30T09:00", "2027-12-03T18:00"],
  ["2-1", "Temel Unity Eğitimi", "2027-12-04T10:00", "2027-12-05T17:00"],
  ["2-2", "Uzmanlık eğitimleri ve ortak dersler", "2027-12-11T10:00", "2027-12-12T17:00"],
  ["3-1", "GameJam: takımlarla oyun geliştirme", "2027-12-18T10:00", "2027-12-20T23:59"],
  ["3-2", "Jüri sunumu ve ödül töreni", "2027-12-23T10:00", "2027-12-23T17:00"],
  ["4", "Sonuçlar ve arşiv", "2027-12-23T17:00", "2027-12-31T23:59"],
];

const INSTRUCTORS = {
  nevfel: { fullName: "Nevfel Emre Çiçek", title: "Uzman Oyun Geliştirici", bio: "Temel Unity eğitimlerini veriyor." },
  serdar: { fullName: "Prof. Dr. Serdar Yılmaz", title: "Sanatçı, Akademisyen", bio: "Oyunlara sanatsal bakış açısı dersini veriyor." },
  elbruz: { fullName: "Elbruz Nart Şuruh", title: "Uzman Oyun Geliştirici", bio: "İleri Unity eğitimini veriyor." },
  emircan: { fullName: "Mehmet Emircan Dede", title: "Uzman Oyun Geliştirici", bio: "İleri Unity eğitimini veriyor." },
  huseyin: { fullName: "Doç. Dr. Hüseyin Güneş", title: "Uzman Oyun Geliştirici, Akademisyen", bio: "Yapay zekâ ile oyun geliştirme eğitimini veriyor." },
  zeynep: { fullName: "Zeynep Yavuz", title: "Bil. Tek. Öğretmeni, 3D Tasarım Uzmanı", bio: "Blender ile 3B modelleme eğitimini veriyor." },
  birkan: { fullName: "Birkan Beyaz", title: "Oyun ve Dijital Reklam Uzmanı", bio: "BeyazAy Games kurucusu; oyun yayınlama ve reklamcılık dersini veriyor." },
} as const;
type Who = keyof typeof INSTRUCTORS;

export const PROGRAM_SESSIONS: { title: string; from: string; to: string; online?: boolean; who: Who[]; description: string }[] = [
  { title: "Temel Unity Eğitimi — 1. Gün", from: "2027-12-04T10:00", to: "2027-12-04T17:00", who: ["nevfel"], description: "Yazılımcı + tasarımcı. Unity ve Visual Studio kurulumu, Git sürüm kontrolü, Unity çalışma alanı, temel oyun geliştirme." },
  { title: "Temel Unity Eğitimi — 2. Gün", from: "2027-12-05T10:00", to: "2027-12-05T14:30", online: true, who: ["nevfel"], description: "Yazılımcı + tasarımcı. Unity ile örnek oyun yapımı." },
  { title: "Oyunlara Sanatsal Bakış Açısı ve Takımların Kurulması", from: "2027-12-05T15:00", to: "2027-12-05T16:30", online: true, who: ["serdar"], description: "Tüm katılımcılar. Ders sonunda 2 yazılımcı + 1 tasarımcıdan oluşan takımlar kurulur." },
  { title: "İleri Unity Eğitimi", from: "2027-12-11T10:00", to: "2027-12-11T17:00", who: ["elbruz", "emircan"], description: "Yazılımcılar için uzmanlık eğitimi." },
  { title: "3B Modelleme (Blender)", from: "2027-12-11T10:00", to: "2027-12-11T17:00", who: ["zeynep"], description: "Tasarımcılar için uzmanlık eğitimi." },
  { title: "Yapay Zekâ ile Oyun Geliştirme", from: "2027-12-12T10:00", to: "2027-12-12T13:00", who: ["huseyin"], description: "Yazılımcılar için uzmanlık eğitimi." },
  { title: "Yapay Zekâ ile Görsel ve Model Üretme", from: "2027-12-12T10:00", to: "2027-12-12T13:00", who: [], description: "Tasarımcılar için uzmanlık eğitimi." },
  { title: "Oyun Yayınlama ve Reklamcılık", from: "2027-12-12T14:00", to: "2027-12-12T17:00", who: ["birkan"], description: "Ortak ders: yazılımcı + tasarımcı." },
];

const NEWS: [string, string, string][] = [
  ["Başvurular açıldı: 40 kişilik kontenjan", "Başvurular açıldı: 16 yazılımcı + 8 tasarımcı", "Kamp ve yarışma ücretsiz. Son başvuru 29 Kasım 2027; sonucu Lobi'den takip et."],
  ["Eğitmen kadrosu açıklandı", "Eğitmen kadrosu açıklandı", "Temel ve ileri Unity, yapay zekâ ile oyun geliştirme, Blender ile 3B modelleme, oyun yayınlama ve reklamcılık."],
  ["Jam finali Balıkesir Teknokent'te", "GameJam Balıkesir Teknokent'te", "3 gün, tek tema, 3 kişilik takımlar. Jürinin seçtiği ilk 3 takıma ödül."],
];

export async function seedProgramDemo(db: Db) {
  const [ev] = await db.select({ id: events.id, opensAt: events.applicationOpensAt }).from(events).where(eq(events.slug, "dino-jam-2027"));
  if (!ev) return false;
  const [done] = await db.select({ id: trainingSessions.id }).from(trainingSessions)
    .where(and(eq(trainingSessions.eventId, ev.id), eq(trainingSessions.title, PROGRAM_SESSIONS[0]!.title))).limit(1);
  if (done) return false;

  await db.transaction(async (tx) => {
    await tx.update(events).set(PROGRAM_EVENT).where(eq(events.id, ev.id));
    await tx.delete(eventStages).where(eq(eventStages.eventId, ev.id));
    await tx.insert(eventStages).values(PROGRAM_STAGES.map(([code, title, from, to], i) => ({
      eventId: ev.id, position: i + 1, code, title, startsAt: from ? at(from) : ev.opensAt ?? new Date(), endsAt: at(to),
    })));

    const [row] = await tx.select({ settings: eventSettings.settings }).from(eventSettings).where(eq(eventSettings.eventId, ev.id));
    const settings = { ...row?.settings, teams: { minSize: 3, maxSize: 3, minDesigners: 1 } };
    await tx.insert(eventSettings).values({ eventId: ev.id, settings })
      .onConflictDoUpdate({ target: eventSettings.eventId, set: { settings, updatedAt: new Date() } });

    for (const [old, title, body] of NEWS) {
      await tx.update(announcements).set({ title, body, updatedAt: new Date() })
        .where(and(eq(announcements.eventId, ev.id), eq(announcements.title, old)));
    }

    const ids = new Map<Who, string>();
    for (const [key, p] of Object.entries(INSTRUCTORS) as [Who, (typeof INSTRUCTORS)[Who]][]) {
      const email = `${key}@egitmen.dinojam.test`;
      await tx.insert(users).values({ email, ...p, publicProfile: true }).onConflictDoNothing();
      const [u] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
      ids.set(key, u!.id);
      await tx.insert(eventRoleAssignments).values({ userId: u!.id, eventId: ev.id, role: "instructor" }).onConflictDoNothing();
    }
    for (const s of PROGRAM_SESSIONS) {
      const who = s.who.map((w) => ids.get(w)!);
      const [row2] = await tx.insert(trainingSessions).values({
        eventId: ev.id, title: s.title, description: s.description, startsAt: at(s.from), endsAt: at(s.to),
        location: s.online ? "Çevrim içi" : PLACE, instructorId: who[0] ?? null,
      }).returning({ id: trainingSessions.id });
      if (who.length) await tx.insert(sessionInstructors).values(who.map((userId) => ({ sessionId: row2!.id, userId })));
    }
  });
  return true;
}
