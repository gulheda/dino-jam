import { z } from "zod";
import { safeExternalUrl } from "@/lib/game-package";

const text = (min: number, max: number, label: string) =>
  z.string().trim().min(min, `${label} en az ${min} karakter olmalı.`).max(max, `${label} en çok ${max} karakter olabilir.`);

/** Boş bırakılabilen kısa metin: boşsa null saklanır. */
const optional = (max: number, label: string) =>
  z.string().trim().max(max, `${label} en çok ${max} karakter olabilir.`).optional().nullable().transform((v) => (v ? v : null));

/** Yalnızca https bağlantı; kullanıcı adı/şifre gömülü bağlantı reddedilir. */
const optionalHttps = (label: string) =>
  z.string().trim().max(300, `${label} en çok 300 karakter olabilir.`).optional().nullable()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || safeExternalUrl(v) !== null, "https:// ile başlayan bir bağlantı gir.");

export const GAME_ROLE_MAX = 80;

export const gameInfoInput = z.object({
  title: text(2, 80, "Oyun adı"),
  description: z.string().trim().max(2000, "Açıklama en çok 2000 karakter olabilir.").default(""),
  genre: optional(40, "Tür"),
  engine: optional(40, "Motor"),
  technologies: optional(300, "Teknolojiler"),
  howToPlay: z.string().trim().max(2000, "Oynanış talimatı en çok 2000 karakter olabilir.").default(""),
  sourceUrl: optionalHttps("Kaynak kodu bağlantısı"),
  trailerUrl: optionalHttps("Tanıtım videosu bağlantısı"),
  /** Üye kimliği → oyundaki görevi. Takımda olmayan kimlik yok sayılır. */
  roles: z.record(z.string(), z.string().trim().max(GAME_ROLE_MAX, `Görev en çok ${GAME_ROLE_MAX} karakter olabilir.`)).default({}),
});
export const versionInput = z.object({
  notes: z.string().trim().max(500, "Sürüm notu en çok 500 karakter olabilir.").default(""),
  externalUrl: z.string().trim().optional().nullable().transform((v) => (v ? v : null)),
});
export const finalizeInput = z.object({ versionId: z.string().uuid("Sürüm seç.") });

export const GAME_MEDIA_KINDS = ["cover", "screenshot", "trailer"] as const;
export type GameMediaKind = (typeof GAME_MEDIA_KINDS)[number];
export const MAX_SCREENSHOTS = 6;
export const gameMediaInput = z.object({ kind: z.enum(GAME_MEDIA_KINDS, "Görsel türü seç.") });
