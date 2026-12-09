import { z } from "zod";

const text = (min: number, max: number, label: string) =>
  z.string().trim().min(min, `${label} en az ${min} karakter olmalı.`).max(max, `${label} en çok ${max} karakter olabilir.`);

export const themeInput = text(2, 120, "Tema");
export const extendInput = z.object({
  minutes: z.union([z.string(), z.number()]).transform((v) => Number(v))
    .pipe(z.number({ message: "Dakika gir." }).int("Tam sayı gir.").min(5, "En az 5 dakika uzatılabilir.").max(720, "Tek seferde en çok 720 dakika (12 saat) uzatılabilir.")),
  reason: text(5, 300, "Gerekçe"),
});
export const taskInput = z.object({
  title: text(2, 120, "Görev başlığı"),
  assigneeId: z.string().optional().nullable().transform((v) => (v ? v : null)),
});
export const TASK_STATUSES = ["todo", "doing", "done"] as const;
export const taskStatusInput = z.enum(TASK_STATUSES, { message: "Geçersiz görev durumu." });
export const devlogInput = text(10, 2000, "Devlog");
export const ticketInput = z.object({ subject: text(3, 120, "Konu"), body: text(10, 2000, "Açıklama") });
export const replyInput = text(2, 2000, "Yanıt");
