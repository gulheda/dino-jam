import type { CSSProperties } from "react";
import tokens from "../../tokens.json";
import { contrastRatio } from "./contrast";

/** Etkinlik temasında değiştirilebilen renkler (FR-02.3). Diğer tokenlar sabit kalır. */
export const THEME_COLOR_KEYS = [
  "color-bg-night", "color-bg-sky", "color-bg-sky-light", "color-bg-surface",
  "color-accent-neon", "color-accent-cyan", "color-accent-glow",
] as const;
export type ThemeColorKey = (typeof THEME_COLOR_KEYS)[number];

export const FONT_CHOICES = {
  pixelify: { label: "Pixelify Sans", stack: "'Pixelify Sans', 'Silkscreen', monospace" },
  silkscreen: { label: "Silkscreen", stack: "'Silkscreen', 'Pixelify Sans', monospace" },
} as const;
export const LAYOUTS = { sahne: "Sahne (yağmur ve yıldızlar)", sade: "Sade (yalnızca bina silüeti)" } as const;

export const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
type Tok = { $value: string };
const c = tokens.color as unknown as Record<string, Record<string, Tok>>;
/** Varsayılan (gece) değerleri tokens.json'dan. */
export const BASE_COLORS: Record<ThemeColorKey | "color-text" | "color-mascot-ink", string> = {
  "color-bg-night": c.bg!.night!.$value, "color-bg-sky": c.bg!.sky!.$value, "color-bg-sky-light": c.bg!["sky-light"]!.$value,
  "color-bg-surface": c.bg!.surface!.$value, "color-accent-neon": c.accent!.neon!.$value, "color-accent-cyan": c.accent!.cyan!.$value,
  "color-accent-glow": c.accent!.glow!.$value, "color-text": (tokens.color.text as Tok).$value,
  "color-mascot-ink": c.mascot!.ink!.$value,
};

/** Tema ile varsayılanların birleşimi üzerinden erişilebilirlik kontrolleri (≥ 4.5:1). */
export function themeContrast(t: Record<string, string>) {
  const v = (k: keyof typeof BASE_COLORS) => (HEX.test(t[k] ?? "") ? t[k]! : BASE_COLORS[k]);
  return [
    { label: "Metin / gece zemini", ratio: contrastRatio(v("color-text"), v("color-bg-night")) },
    { label: "Metin / kart zemini", ratio: contrastRatio(v("color-text"), v("color-bg-surface")) },
    { label: "Düğme yazısı / neon", ratio: contrastRatio(v("color-mascot-ink"), v("color-accent-neon")) },
    { label: "Vurgu (camgöbeği) / kart zemini", ratio: contrastRatio(v("color-accent-cyan"), v("color-bg-surface")) },
  ].map((x) => ({ ...x, ok: x.ratio >= 4.5 }));
}

/**
 * Etkinlik tema sürümündeki tokenları CSS değişkenlerine çevirir. Yalnızca izinli anahtar + hex
 * ya da izinli seçim kabul edilir (CSS enjeksiyonu yok).
 */
export function themeStyle(tokens: Record<string, string> | null | undefined): CSSProperties {
  const style: Record<string, string> = {};
  for (const [k, v] of Object.entries(tokens ?? {})) {
    if ((THEME_COLOR_KEYS as readonly string[]).includes(k) && HEX.test(v)) style[`--${k}`] = v;
    if (k === "font-display" && v in FONT_CHOICES) style["--font-display"] = FONT_CHOICES[v as keyof typeof FONT_CHOICES].stack;
  }
  return style as CSSProperties;
}

export const themeLayout = (tokens: Record<string, string> | null | undefined): keyof typeof LAYOUTS =>
  tokens?.layout === "sade" ? "sade" : "sahne";
