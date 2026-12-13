import { z } from "zod";

/** Konu etiketleri: "#jam #ekip-ruhu" → ["jam", "ekip-ruhu"]. Kişi etiketlemesi yok. */
export const TAG_RE = /^[\p{Ll}\p{N}][\p{Ll}\p{N}-]{1,23}$/u;
export function parseTags(raw: string): string[] | null {
  const parts = raw.split(/[\s,]+/).map((t) => t.replace(/^#/, "").toLocaleLowerCase("tr-TR")).filter(Boolean);
  const tags = [...new Set(parts)];
  if (tags.length > 5 || tags.some((t) => !TAG_RE.test(t))) return null;
  return tags;
}

export const mediaInput = z.object({
  caption: z.string().trim().max(280, "Açıklama en çok 280 karakter olabilir.").default(""),
  album: z.string().trim().max(40, "Albüm adı en çok 40 karakter olabilir.").optional().nullable().transform((v) => v || null),
  tags: z.string().trim().max(200).default("").transform((v, ctx) => {
    const t = parseTags(v);
    if (!t) { ctx.addIssue({ code: "custom", message: "En çok 5 etiket; her biri 2–24 harf, rakam ya da tire." }); return z.NEVER; }
    return t;
  }),
});

export const commentInput = z.object({ body: z.string().trim().min(1, "Yorum boş olamaz.").max(500, "Yorum en çok 500 karakter olabilir.") });
export const reportInput = z.object({ reason: z.string().trim().min(3, "Kısaca neden şikâyet ettiğini yaz.").max(300, "Gerekçe en çok 300 karakter olabilir.") });
export const moderationInput = z.object({
  decision: z.enum(["approve", "reject", "hide"], { message: "Karar seç." }),
  reason: z.string().trim().max(300).optional().nullable().transform((v) => v || null),
}).refine((d) => d.decision === "approve" || !!d.reason, { message: "Reddetme ve gizlemede gerekçe yaz.", path: ["reason"] });
