import { z } from "zod";

/** Konu etiketleri: "#jam #ekip-ruhu" → ["jam", "ekip-ruhu"]. Kişi ve takım etiketleri ayrı alanlarda (FEAT-26). */
export const TAG_RE = /^[\p{Ll}\p{N}][\p{Ll}\p{N}-]{1,23}$/u;
export function parseTags(raw: string): string[] | null {
  const parts = raw.split(/[\s,]+/).map((t) => t.replace(/^#/, "").toLocaleLowerCase("tr-TR")).filter(Boolean);
  const tags = [...new Set(parts)];
  if (tags.length > 5 || tags.some((t) => !TAG_RE.test(t))) return null;
  return tags;
}

export const MEDIA_VISIBILITIES = ["public", "event"] as const;
export type MediaVisibility = (typeof MEDIA_VISIBILITIES)[number];
export const VISIBILITY_LABEL: Record<MediaVisibility, string> = { public: "Herkese açık", event: "Yalnızca etkinlik üyeleri" };
export const MAX_PEOPLE_TAGS = 20;
export const MAX_TEAM_TAGS = 10;

export const mediaInput = z.object({
  caption: z.string().trim().max(280, "Açıklama en çok 280 karakter olabilir.").default(""),
  album: z.string().trim().max(40, "Albüm adı en çok 40 karakter olabilir.").optional().nullable().transform((v) => v || null),
  tags: z.string().trim().max(200).default("").transform((v, ctx) => {
    const t = parseTags(v);
    if (!t) { ctx.addIssue({ code: "custom", message: "En çok 5 etiket; her biri 2–24 harf, rakam ya da tire." }); return z.NEVER; }
    return t;
  }),
  /** Ödev 15: herkese açık ya da yalnızca etkinlik üyelerine. */
  visibility: z.enum(MEDIA_VISIBILITIES, "Görünürlük seç.").default("public"),
  people: z.array(z.string().uuid("Geçersiz kişi.")).max(MAX_PEOPLE_TAGS, `En çok ${MAX_PEOPLE_TAGS} kişi etiketlenebilir.`).default([]),
  teams: z.array(z.string().uuid("Geçersiz takım.")).max(MAX_TEAM_TAGS, `En çok ${MAX_TEAM_TAGS} takım etiketlenebilir.`).default([]),
});

export const visibilityInput = z.object({ visibility: z.enum(MEDIA_VISIBILITIES, "Görünürlük seç.") });

export const commentInput = z.object({ body: z.string().trim().min(1, "Yorum boş olamaz.").max(500, "Yorum en çok 500 karakter olabilir.") });
export const reportInput = z.object({ reason: z.string().trim().min(3, "Kısaca neden şikâyet ettiğini yaz.").max(300, "Gerekçe en çok 300 karakter olabilir.") });
export const moderationInput = z.object({
  decision: z.enum(["approve", "reject", "hide"], { message: "Karar seç." }),
  reason: z.string().trim().max(300).optional().nullable().transform((v) => v || null),
}).refine((d) => d.decision === "approve" || !!d.reason, { message: "Reddetme ve gizlemede gerekçe yaz.", path: ["reason"] });
