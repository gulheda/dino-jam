import { z } from "zod";

const oneLine = (s: string) => !/[\r\n]/.test(s);

export const conceptValue = z.string().trim().min(2, "Kavram en az 2 karakter olmalı.").max(40, "Kavram en çok 40 karakter olabilir.").refine(oneLine, "Tek satır yaz.");
export const colorValue = z.string().trim().toUpperCase().regex(/^#[0-9A-F]{6}$/, "Renk #RRGGBB biçiminde olmalı.");
export const sentenceValue = z.string().trim().min(10, "Cümle en az 10 karakter olmalı.").max(160, "Cümle en çok 160 karakter olabilir.").refine(oneLine, "Tek satır yaz.");

export const deadlineInput = z.object({ closesAt: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.date({ error: "Geçerli bir tarih gir." }).nullable()) });
export const hideInput = z.object({ reason: z.string().trim().min(5, "Gerekçe en az 5 karakter olmalı.").max(200) });
