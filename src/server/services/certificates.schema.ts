import { z } from "zod";

/** Elle tanımlanabilen türler; ödül belgesi yalnızca koşuldan (sonuçlardan) gelir. */
export const MANUAL_KINDS = ["participation", "instructor", "jury"] as const;

export const issueInput = z.object({
  userId: z.string().uuid({ message: "Kişi seç." }),
  kind: z.enum(MANUAL_KINDS, { message: "Belge türü seç." }),
});

export const revokeInput = z.object({
  reason: z.string().trim().min(5, "Gerekçe en az 5 karakter olmalı.").max(300, "Gerekçe en çok 300 karakter olabilir."),
});
