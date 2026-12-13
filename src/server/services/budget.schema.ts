import { z } from "zod";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, INVENTORY_CATEGORIES, INVENTORY_STATUS, MEALS, SPONSOR_TIERS } from "@/lib/budget";

const keys = <T extends Record<string, string>>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];

/** "1.250,50" ya da "1250.5" → kuruş. */
export const money = (label: string, { min = 0, required = true } = {}) => {
  const base = z.union([z.string(), z.number()]).optional().nullable().transform((v) => (v == null ? "" : String(v).trim()));
  const parsed = base.transform((v, ctx) => {
    if (!v) {
      if (required) ctx.addIssue({ code: "custom", message: `${label} gir.` });
      return null;
    }
    const n = Number(v.replace(/\s|TL|₺/gi, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
    if (!Number.isFinite(n)) { ctx.addIssue({ code: "custom", message: "Geçerli bir tutar gir." }); return z.NEVER; }
    const k = Math.round(n * 100);
    if (k < min * 100) { ctx.addIssue({ code: "custom", message: min > 0 ? `${label} sıfırdan büyük olmalı.` : `${label} negatif olamaz.` }); return z.NEVER; }
    if (k > 1_000_000_000) { ctx.addIssue({ code: "custom", message: `${label} en fazla 10.000.000 TL olabilir.` }); return z.NEVER; }
    return k;
  });
  return parsed;
};

const text = (min: number, max: number, label: string) =>
  z.string().trim().min(min, min === 1 ? `${label} boş olamaz.` : `${label} en az ${min} karakter olmalı.`).max(max, `${label} en çok ${max} karakter olabilir.`);
const optText = (max: number) => z.string().trim().max(max, `En çok ${max} karakter.`).default("");
const optId = z.string().trim().optional().nullable().transform((v) => v || null).pipe(z.uuid("Listeden seç.").nullable());
const count = (label: string, min = 0) => z.coerce.number({ message: `${label} sayı olmalı.` }).int(`${label} tam sayı olmalı.`).min(min, min ? `${label} en az ${min}.` : `${label} negatif olamaz.`).max(100000, `${label} çok büyük.`);
const date = z.coerce.date({ message: "Geçerli bir tarih gir." });

export const sponsorInput = z.object({
  name: text(2, 80, "Sponsor adı"),
  tier: z.enum(keys(SPONSOR_TIERS), { message: "Seviye seç." }),
  websiteUrl: z.string().trim().max(200).optional().nullable().transform((v) => v || null),
  cash: money("Nakit katkı", { required: false }).transform((v) => v ?? 0),
  inKind: optText(300),
  isPublic: z.union([z.string(), z.boolean()]).optional().nullable().transform((v) => v === "on" || v === "true" || v === true),
});

export const entryInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("expense"), category: z.enum(keys(EXPENSE_CATEGORIES), { message: "Kategori seç." }) }),
  z.object({ kind: z.literal("income"), category: z.enum(keys(INCOME_CATEGORIES), { message: "Kategori seç." }) }),
], { message: "Gelir mi gider mi seç." }).and(z.object({
  title: text(2, 120, "Açıklama"),
  amount: money("Tutar", { min: 0.01 }),
  occurredOn: date,
  sponsorId: optId,
  note: optText(300),
}));

export const inventoryInput = z.object({
  name: text(2, 80, "Malzeme adı"),
  category: z.enum(keys(INVENTORY_CATEGORIES), { message: "Kategori seç." }),
  quantity: count("Miktar"),
  unit: z.string().trim().max(20).default("adet").transform((v) => v || "adet"),
  unitCost: money("Birim maliyet", { required: false }),
  sponsorId: optId,
  responsibleId: optId,
  location: optText(80),
});

export const inventoryUpdate = z.object({
  status: z.enum(keys(INVENTORY_STATUS), { message: "Durum seç." }),
  quantity: count("Miktar"),
  responsibleId: optId,
});

export const cateringInput = z.object({
  servedAt: date,
  meal: z.enum(keys(MEALS), { message: "Öğün seç." }),
  headcount: count("Kişi sayısı", 1),
  unitCost: money("Kişi başı maliyet", { required: false }).transform((v) => v ?? 0),
  supplier: optText(80),
  sponsorId: optId,
  note: optText(200),
});
