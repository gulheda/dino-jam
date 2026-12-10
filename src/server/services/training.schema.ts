import { z } from "zod";

const date = z.coerce.date({ message: "Geçerli bir tarih ve saat gir." });
const text = (min: number, max: number, label: string) =>
  z.string().trim().min(min, `${label} en az ${min} karakter olmalı.`).max(max, `${label} en çok ${max} karakter olabilir.`);

export const sessionPlanInput = z.object({
  title: text(3, 120, "Başlık"),
  description: z.string().trim().max(2000, "Açıklama en çok 2000 karakter olabilir.").default(""),
  startsAt: date,
  endsAt: date,
  location: z.string().trim().max(120).optional().nullable().transform((v) => v || null),
  instructorIds: z.array(z.string().trim()).max(6, "En çok 6 eğitmen.").default([]),
}).refine((s) => s.endsAt > s.startsAt, { message: "Bitiş başlangıçtan sonra olmalı.", path: ["endsAt"] });

export const cancelReason = text(5, 300, "Gerekçe");
export const materialInput = z.object({ title: text(2, 120, "Materyal adı"), url: z.string().trim().optional().nullable().transform((v) => v || null) });
export const questionInput = z.object({ body: text(5, 1000, "Soru") });
export const answerInput = z.object({ answer: text(2, 2000, "Yanıt") });
export const ratingInput = z.object({
  rating: z.coerce.number({ message: "1–5 arası puan seç." }).int("1–5 arası puan seç.").min(1, "1–5 arası puan seç.").max(5, "1–5 arası puan seç."),
  comment: z.string().trim().max(1000, "Yorum en çok 1000 karakter olabilir.").default(""),
});
