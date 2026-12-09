import { z } from "zod";

/** BAÜN öğrenci veya personel e-postası. */
export const BAUN_EMAIL = /^[^\s@]+@(ogr\.)?balikesir\.edu\.tr$/i;

export const applicationInput = z.object({
  eventId: z.string().uuid(),
  studentNo: z.string().trim().regex(/^\d{6,12}$/, "Öğrenci numarası 6–12 haneli olmalı."),
  fullName: z.string().trim().min(3, "Ad soyad en az 3 karakter olmalı.").max(120),
  email: z.string().trim().toLowerCase().regex(BAUN_EMAIL, "BAÜN e-posta adresi gerekli (@ogr.balikesir.edu.tr)."),
  phone: z.string().trim().regex(/^\+?[0-9 ]{10,16}$/, "Geçerli bir telefon numarası gir."),
  faculty: z.string().trim().min(2).max(120),
  department: z.string().trim().min(2).max(120),
  classYear: z.coerce.number().int().min(1).max(6),
  githubUrl: z.string().trim().url().regex(/^https:\/\/github\.com\/[\w-]+\/?$/, "GitHub profil bağlantısı olmalı.")
    .optional().or(z.literal("").transform(() => undefined)),
  motivation: z.string().trim().min(20, "Motivasyon en az 20 karakter olmalı.").max(2000),
  kvkkConsent: z.boolean().refine((v) => v === true, "Devam etmek için aydınlatma metnini onaylaman gerekiyor."),
  /** Dinamik alan yanıtları; etkinliğin alan tanımına göre ayrıca doğrulanır. */
  extra: z.record(z.string(), z.unknown()).default({}),
});

export type FormFieldDef = {
  key: string; label: string; type: "text" | "textarea" | "select" | "checkbox" | "url";
  required: boolean; options: string[]; help: string | null;
};

/** Etkinliğin dinamik alanlarından Zod şeması üretir (FR-03.4). Tanımsız anahtarlar atılır. */
export function buildExtraSchema(fields: FormFieldDef[]) {
  const shape: Record<string, z.ZodType> = {};
  for (const f of fields) {
    let s: z.ZodType;
    if (f.type === "checkbox") {
      s = f.required ? z.literal(true, { error: "Bu kutuyu işaretlemen gerekiyor." }) : z.boolean().optional();
    } else {
      const check = (v: string) =>
        f.type === "select" ? f.options.includes(v) : f.type === "url" ? /^https:\/\/[^\s<>"]+$/.test(v) : true;
      const checkMsg = f.type === "select" ? "Listeden bir seçenek seç." : "https:// ile başlayan bir bağlantı gir.";
      const text = z.string({ error: "Bu alan zorunlu." }).trim().max(f.type === "textarea" ? 1000 : 300, "Çok uzun.");
      s = f.required
        ? text.min(1, "Bu alan zorunlu.").refine(check, checkMsg)
        : text.optional().transform((v) => (v ? v : undefined)).refine((v) => v === undefined || check(v), checkMsg);
    }
    shape[f.key] = s;
  }
  return z.object(shape).strip();
}

export type ApplicationInput = z.input<typeof applicationInput>;
