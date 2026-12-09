import { z } from "zod";

/** "1.250,50" ya da "1250.5" → kuruş. */
const tl = z.string().trim().min(1, "Saat ücretini gir.")
  .transform((v) => Number(v.replace(/\s|TL/gi, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")))
  .pipe(z.number({ message: "Geçerli bir tutar gir." }).min(0, "Tutar negatif olamaz.").max(100000, "Saat ücreti en fazla 100.000 TL olabilir."))
  .transform((n) => Math.round(n * 100));

const minutes = z.coerce.number({ message: "Dakikayı sayı olarak gir." }).int("Dakika tam sayı olmalı.").min(0, "Dakika negatif olamaz.").max(1440, "Bir oturum en fazla 1440 dakika olabilir.");
const email = z.string().trim().toLowerCase().max(200).optional().transform((v) => v || null).pipe(z.email("Geçerli bir e-posta gir.").nullable());
const uuid = z.string().trim().optional().transform((v) => v || null).pipe(z.uuid("Oturum bulunamadı.").nullable());

export const rateInput = z.object({ email, sessionId: uuid, hourly: tl })
  .refine((r) => r.email || r.sessionId, { message: "Kişi ya da oturumdan en az birini seç; varsayılan tarife Yapılandırma merkezinde.", path: ["email"] });
export const workInput = z.object({ email: z.string().trim().toLowerCase().pipe(z.email("Geçerli bir e-posta gir.")), minutes });
export const correctionInput = z.object({ minutes, reason: z.string().trim().min(5, "Düzeltme gerekçesini yaz (en az 5 karakter).").max(300) });
