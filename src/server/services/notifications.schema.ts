import { z } from "zod";

export const AUDIENCE_ROLES = ["participant", "instructor", "assistant_instructor", "jury", "organizer"] as const;
const optDate = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.date({ error: "Geçerli bir tarih gir." }).nullable());
const flag = z.union([z.boolean(), z.string()]).optional().transform((v) => v === true || v === "on" || v === "1" || v === "true");

export const announcementInput = z.object({
  title: z.string().trim().min(3, "Başlık en az 3 karakter olmalı.").max(120, "Başlık en çok 120 karakter olabilir."),
  body: z.string().trim().min(3, "Metin en az 3 karakter olmalı.").max(4000, "Metin en çok 4000 karakter olabilir."),
  audience: z.array(z.enum(AUDIENCE_ROLES, { message: "Geçersiz rol." })).max(AUDIENCE_ROLES.length).default([]),
  isPublic: flag,
  sendEmail: flag,
  publishedAt: optDate,
  publishNow: flag,
});

export const templateInput = z.object({
  subject: z.string().trim().min(3, "Konu en az 3 karakter olmalı.").max(150, "Konu en çok 150 karakter olabilir."),
  body: z.string().trim().min(10, "Gövde en az 10 karakter olmalı.").max(4000, "Gövde en çok 4000 karakter olabilir."),
});
