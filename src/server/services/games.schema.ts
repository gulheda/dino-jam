import { z } from "zod";

const text = (min: number, max: number, label: string) =>
  z.string().trim().min(min, `${label} en az ${min} karakter olmalı.`).max(max, `${label} en çok ${max} karakter olabilir.`);

export const gameInfoInput = z.object({
  title: text(2, 80, "Oyun adı"),
  description: z.string().trim().max(2000, "Açıklama en çok 2000 karakter olabilir.").default(""),
});
export const versionInput = z.object({
  notes: z.string().trim().max(500, "Sürüm notu en çok 500 karakter olabilir.").default(""),
  externalUrl: z.string().trim().optional().nullable().transform((v) => (v ? v : null)),
});
export const finalizeInput = z.object({ versionId: z.string().uuid("Sürüm seç.") });
