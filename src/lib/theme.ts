import type { CSSProperties } from "react";

const KEY = /^color-[a-z0-9-]+$/;
const HEX = /^#[0-9a-fA-F]{3,8}$/;

/** Etkinlik tema sürümündeki tokenları CSS değişkenlerine çevirir. Yalnızca renk anahtarı + hex kabul edilir (CSS enjeksiyonu yok). */
export function themeStyle(tokens: Record<string, string> | null | undefined): CSSProperties {
  const style: Record<string, string> = {};
  for (const [k, v] of Object.entries(tokens ?? {})) if (KEY.test(k) && HEX.test(v)) style[`--${k}`] = v;
  return style as CSSProperties;
}
