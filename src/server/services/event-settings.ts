import { eq } from "drizzle-orm";
import { z } from "zod";
import { unknownPlaceholder } from "@/lib/certificates";
import { can, type Actor } from "../auth/can";
import type { Db } from "../db/client";
import { auditLogs, eventSettings, events } from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { validateCriteriaWeights } from "./jury-criteria";
import { parse } from "./validation";

const int = (min: number, max: number) => z.coerce.number().int("Tam sayı olmalı.").min(min, `En az ${min}.`).max(max, `En fazla ${max}.`);

/** Belge şablonu alanları (ödev 16). */
const tplTitle = z.string().trim().max(60, "Başlık en çok 60 karakter.").default("");
const tplText = z.string().trim().max(400, "Metin en çok 400 karakter.").default("")
  .refine((v) => !unknownPlaceholder(v), "Yalnızca {etkinlik} ve {detay} yer tutucuları kullanılabilir.");

/** Etkinlik bazlı ayarlar (FR-20.1). Sonraki modüller sabit değer yerine buradan okur. */
export const SETTINGS_SCHEMA = {
  selection: z.object({
    priorityClassYears: z.array(int(1, 6)).max(6),
    classYearBonus: int(0, 100), previousRejectBonus: int(0, 100), waitlistSize: int(0, 200), confirmationDays: int(1, 30),
    /** AGNO katkısı: 4,00 ortalama bu kadar puan getirir, diğerleri orantılı (0 kapalı). */
    gpaBonus: int(0, 100).default(20),
    /** GitHub katkısı: son 1 yıl 300+ katkı ve 10+ açık repo bu kadar puan getirir, azı orantılı (0 kapalı). */
    githubBonus: int(0, 100).default(10),
  }),
  /** Vitrin görünürlüğü (ödev 02 "görünürlük ayarları"): açılış sayfasında hangi bölümler gösterilir. */
  visibility: z.object({ showQuota: z.boolean(), showTeam: z.boolean(), showSponsors: z.boolean(), showFaq: z.boolean(), showRules: z.boolean() }),
  /** Başvuru formundaki fakülte/bölüm listesi (ödev 03); biçim: parseFaculties. */
  faculties: z.object({ text: z.string().trim().max(8000, "Liste çok uzun.") }),
  attendance: z.object({ thresholdPercent: int(0, 100), qrTtlSeconds: int(10, 600) }),
  teams: z.object({ minSize: int(1, 10), maxSize: int(1, 10), minDesigners: int(0, 5).default(1) }).refine((t) => t.minSize <= t.maxSize, { message: "En az kişi sayısı en çoktan büyük olamaz.", path: ["minSize"] }),
  creativeInputs: z.object({ concepts: int(0, 5).default(2), colors: int(0, 5).default(2), sentences: int(0, 3).default(1), perTeam: int(0, 20) }),
  payouts: z.object({ instructorHourly: int(0, 100000), assistantHourly: int(0, 100000) }),
  review: z.object({ criteria: z.array(z.object({ name: z.string().trim().min(1).max(60), weight: z.coerce.number() })).min(1).max(8) }),
  jury: z.object({
    criteria: z.array(z.object({ name: z.string().trim().min(1).max(60), weight: z.coerce.number() })).min(1).max(12),
    tieBreak: z.enum(["criteria", "shared"], { message: "Eşitlik kuralı seç." }).default("criteria"),
  }),
  certificates: z.object({
    minAttendancePercent: int(0, 100), requireSubmission: z.boolean(),
    /** Belgede imza bloğu (FR-16.1); eski kayıtlarda yoksa varsayılan. */
    signerName: z.string().trim().min(3, "En az 3 karakter.").max(80, "En çok 80 karakter.").default("DINO JAM Organizasyon Kurulu"),
    signerTitle: z.string().trim().min(3, "En az 3 karakter.").max(80, "En çok 80 karakter.").default("Balıkesir Üniversitesi"),
    // Etkinliğe özel belge şablonu (ödev 16). Boş bırakılan alan varsayılan metni kullanır.
    participationTitle: tplTitle, participationText: tplText,
    awardTitle: tplTitle, awardText: tplText,
    instructorTitle: tplTitle, instructorText: tplText,
    juryTitle: tplTitle, juryText: tplText,
  }),
  /** Son tarihten kaç saat önce hatırlatma e-postası gider; 0 kapalı (FR-14.2). */
  reminders: z.object({ confirmHours: int(0, 168), inputsHours: int(0, 168), submissionHours: int(0, 168) }),
  /** Depolama kotası ve saklama süreleri (ödev 24). Kota MB, süre gün. */
  storage: z.object({
    mediaQuotaMb: int(10, 5000), gameQuotaMb: int(10, 5000),
    transcriptRetentionDays: int(30, 1825), mediaRetentionDays: int(1, 365),
  }),
} as const;

const DEFAULT_FACULTIES = [
  "Mühendislik Fakültesi: Bilgisayar Mühendisliği, Elektrik-Elektronik Mühendisliği, Endüstri Mühendisliği, Makine Mühendisliği, İnşaat Mühendisliği, Çevre Mühendisliği, Gıda Mühendisliği, Jeoloji Mühendisliği",
  "Fen-Edebiyat Fakültesi: Matematik, Fizik, Kimya, Biyoloji, Türk Dili ve Edebiyatı, Tarih, Coğrafya, Sosyoloji, Psikoloji",
  "Necatibey Eğitim Fakültesi: Bilgisayar ve Öğretim Teknolojileri Eğitimi, Matematik Eğitimi, Fen Bilgisi Eğitimi, Resim-İş Eğitimi, Müzik Eğitimi",
  "İktisadi ve İdari Bilimler Fakültesi: İşletme, İktisat, Kamu Yönetimi, Uluslararası İlişkiler, Yönetim Bilişim Sistemleri",
  "Mimarlık Fakültesi: Mimarlık, İç Mimarlık",
  "Güzel Sanatlar Fakültesi: Grafik Tasarımı, Resim, Heykel, Seramik ve Cam, Geleneksel Türk Sanatları",
  "Tıp Fakültesi",
  "Sağlık Bilimleri Fakültesi",
  "Turizm Fakültesi",
  "Balıkesir Meslek Yüksekokulu: Bilgisayar Programcılığı, Grafik Tasarımı",
].join("\n");

export type SettingsSection = keyof typeof SETTINGS_SCHEMA;
export type EventSettings = { [K in SettingsSection]: z.output<(typeof SETTINGS_SCHEMA)[K]> };

export const DEFAULT_SETTINGS: EventSettings = {
  selection: { priorityClassYears: [2, 3], classYearBonus: 10, previousRejectBonus: 5, waitlistSize: 10, confirmationDays: 3, gpaBonus: 20, githubBonus: 10 },
  faculties: { text: DEFAULT_FACULTIES },
  visibility: { showQuota: true, showTeam: true, showSponsors: true, showFaq: true, showRules: true },
  attendance: { thresholdPercent: 70, qrTtlSeconds: 30 },
  teams: { minSize: 3, maxSize: 5, minDesigners: 1 },
  creativeInputs: { concepts: 2, colors: 2, sentences: 1, perTeam: 3 },
  payouts: { instructorHourly: 750, assistantHourly: 400 },
  review: { criteria: [{ name: "Motivasyon", weight: 40 }, { name: "Deneyim ve portfolyo", weight: 30 }, { name: "Akademik durum", weight: 30 }] },
  jury: { criteria: [{ name: "Eğlence", weight: 30 }, { name: "Tema uyumu", weight: 25 }, { name: "Görsel ve ses", weight: 20 }, { name: "Teknik", weight: 25 }], tieBreak: "criteria" },
  certificates: {
    minAttendancePercent: 70, requireSubmission: true, signerName: "DINO JAM Organizasyon Kurulu", signerTitle: "Balıkesir Üniversitesi",
    participationTitle: "", participationText: "", awardTitle: "", awardText: "", instructorTitle: "", instructorText: "", juryTitle: "", juryText: "",
  },
  reminders: { confirmHours: 24, inputsHours: 24, submissionHours: 3 },
  storage: { mediaQuotaMb: 200, gameQuotaMb: 300, transcriptRetentionDays: 365, mediaRetentionDays: 30 },
};

/** Kayıtlı değerler varsayılanlarla birleştirilir; bozuk bölüm varsayılana düşer (şema evrimi migrasyonsuz). */
export async function getEventSettings(db: Db, eventId: string): Promise<EventSettings> {
  const [row] = await db.select({ settings: eventSettings.settings }).from(eventSettings).where(eq(eventSettings.eventId, eventId));
  const out = structuredClone(DEFAULT_SETTINGS) as Record<SettingsSection, unknown>;
  for (const key of Object.keys(SETTINGS_SCHEMA) as SettingsSection[]) {
    const r = SETTINGS_SCHEMA[key].safeParse(row?.settings?.[key]);
    if (r.success) out[key] = r.data;
  }
  return out as EventSettings;
}

export async function updateEventSettings<K extends SettingsSection>(db: Db, actor: Actor, eventId: string, section: K, raw: unknown) {
  if (!Object.hasOwn(SETTINGS_SCHEMA, section)) throw new ValidationError("Bilinmeyen ayar bölümü.");
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const [event] = await db.select({ status: events.status }).from(events).where(eq(events.id, eventId));
  if (!event) throw new NotFoundError("Etkinlik bulunamadı.");
  if (event.status === "archived") throw new ConflictError("Arşivlenmiş etkinliğin ayarları değiştirilemez.");
  const value = parse(SETTINGS_SCHEMA[section] as z.ZodType, raw, "Ayarlarda düzeltilmesi gereken alanlar var.");
  if (section === "jury" || section === "review") validateCriteriaWeights((value as EventSettings["jury"]).criteria);

  await db.transaction(async (tx) => {
    const [cur] = await tx.select({ settings: eventSettings.settings }).from(eventSettings).where(eq(eventSettings.eventId, eventId)).for("update");
    const settings = { ...(cur?.settings ?? {}), [section]: value };
    await tx.insert(eventSettings).values({ eventId, settings, updatedBy: actor.userId })
      .onConflictDoUpdate({ target: eventSettings.eventId, set: { settings, updatedBy: actor.userId, updatedAt: new Date() } });
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "event.settings_updated", entity: "event", entityId: eventId, data: { section } });
  });
}
