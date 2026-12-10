import { z } from "zod";

const optDate = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.date({ error: "Geçerli bir tarih gir." }).nullable());

export const juryScoreInput = z.object({
  scores: z.record(z.string(), z.union([z.string(), z.number()])),
  feedback: z.string().trim().max(2000, "Geri bildirim en çok 2000 karakter olabilir.").default(""),
  submit: z.union([z.boolean(), z.string()]).optional().transform((v) => v === true || v === "on" || v === "1" || v === "true"),
});

export const scheduleInput = z.object({ resultsRevealAt: optDate, votingClosesAt: optDate.optional().transform((v) => v ?? null) })
  .refine((v) => !v.votingClosesAt || !v.resultsRevealAt || v.votingClosesAt <= v.resultsRevealAt, { message: "Oylama, sonuç açıklanmadan önce kapanmalı.", path: ["votingClosesAt"] });

export const AWARD_KINDS = ["rank", "criterion", "special", "public"] as const;
export const awardInput = z.object({
  name: z.string().trim().min(2, "Ödül adı en az 2 karakter olmalı.").max(60, "Ödül adı en çok 60 karakter olabilir."),
  kind: z.enum(AWARD_KINDS, { message: "Ödül türü seç." }),
  rank: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(1, "1–10 arası.").max(10, "1–10 arası.").nullable()).optional(),
  criterion: z.string().trim().optional(),
  gameId: z.string().trim().optional(),
});
