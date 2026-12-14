import { z } from "zod";

/** BAÜN öğrenci veya personel e-postası. */
export const BAUN_EMAIL = /^[^\s@]+@(ogr\.)?balikesir\.edu\.tr$/i;

export const APPLICATION_CATEGORIES = ["programmer", "designer"] as const;
export type ApplicationCategory = (typeof APPLICATION_CATEGORIES)[number];

const optionalText = (max: number) =>
  z.string().trim().max(max, `En çok ${max} karakter.`).optional().nullable().transform((v) => (v ? v : undefined));

export const gpaInput = z.preprocess(
  (v) => (typeof v === "string" ? (v.trim() === "" ? undefined : Number(v.trim().replace(",", "."))) : v),
  z.number({ error: "Genel not ortalamanı gir (ör. 3,25)." })
    .min(0, "Not ortalaması 0,00 ile 4,00 arasında olmalı.").max(4, "Not ortalaması 0,00 ile 4,00 arasında olmalı.")
    .refine((n) => Number.isFinite(n) && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "En çok iki ondalık basamak yaz (ör. 3,25)."),
).transform((n) => Math.round(n * 100));

export const applicationInput = z.object({
  eventId: z.string().uuid(),
  studentNo: z.string().trim().regex(/^\d{6,12}$/, "Öğrenci numarası 6–12 haneli olmalı."),
  fullName: z.string().trim().min(3, "Ad soyad en az 3 karakter olmalı.").max(120),
  email: z.string().trim().toLowerCase().regex(BAUN_EMAIL, "BAÜN e-posta adresi gerekli (@ogr.balikesir.edu.tr)."),
  phone: z.string().trim().regex(/^\+?[0-9 ]{10,16}$/, "Geçerli bir telefon numarası gir."),
  faculty: z.string().trim().min(2).max(120),
  department: z.string().trim().min(2).max(120),
  classYear: z.coerce.number().int().min(1).max(6),
  /** Genel not ortalaması, 4'lük sistem; "3,25" ya da "3.25" kabul edilir, yüzde bire yuvarlanır. */
  gpa: gpaInput,
  category: z.enum(APPLICATION_CATEGORIES, { error: "Programcı ya da tasarımcı seç." }),
  githubUrl: z.string().trim().url().regex(/^https:\/\/github\.com\/[\w-]+\/?$/, "GitHub profil bağlantısı olmalı.")
    .optional().or(z.literal("").transform(() => undefined)),
  portfolioUrl: optionalText(300).refine((v) => v === undefined || /^https:\/\/[^\s<>"]+$/.test(v), "https:// ile başlayan bir bağlantı gir."),
  experience: optionalText(1000),
  technologies: optionalText(300),
  motivation: optionalText(2000),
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

/** Başvuru sahibinin süre içinde değiştirebileceği alanlar: kimlik (öğrenci no, e-posta) ve rıza değişmez. */
export const applicationUpdateInput = applicationInput.omit({ eventId: true, studentNo: true, email: true, kvkkConsent: true });
export type ApplicationUpdateInput = z.input<typeof applicationUpdateInput>;

/** Ayarlardaki fakülte/bölüm metni: her satır "Fakülte: Bölüm, Bölüm". Bölüm yazılmazsa bölüm serbest girilir. */
export function parseFaculties(text: string): { name: string; departments: string[] }[] {
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const i = line.indexOf(":");
    const name = (i < 0 ? line : line.slice(0, i)).trim();
    const departments = i < 0 ? [] : line.slice(i + 1).split(",").map((d) => d.trim()).filter(Boolean);
    return { name, departments };
  }).filter((f) => f.name);
}

/** 325 → "3,25" */
export const formatGpa = (centi: number | null | undefined) => (centi == null ? "—" : (centi / 100).toFixed(2).replace(".", ","));
export const CATEGORY_LABEL: Record<ApplicationCategory, string> = { programmer: "Programcı", designer: "Tasarımcı" };
