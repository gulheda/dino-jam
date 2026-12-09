import { FONT_CHOICES, HEX, LAYOUTS, THEME_COLOR_KEYS, themeContrast } from "@/lib/theme";
import { ValidationError } from "../errors";

/** Tema sürümü doğrulaması: izin listesi + erişilebilir kontrast (FR-02.3). */
export function validateThemeTokens(raw: Record<string, unknown>): Record<string, string> {
  const fields: Record<string, string[]> = {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v !== "string") { fields[k] = ["Geçersiz değer."]; continue; }
    if ((THEME_COLOR_KEYS as readonly string[]).includes(k)) {
      if (!HEX.test(v)) fields[k] = ["#RRGGBB biçiminde bir renk gir."]; else out[k] = v.toUpperCase();
    } else if (k === "font-display") {
      if (!(v in FONT_CHOICES)) fields[k] = ["Listeden bir font seç."]; else out[k] = v;
    } else if (k === "layout") {
      if (!(v in LAYOUTS)) fields[k] = ["Listeden bir düzen seç."]; else out[k] = v;
    } else fields[k] = ["Bu tema anahtarı değiştirilemez."];
  }
  if (Object.keys(fields).length) throw new ValidationError("Temada düzeltilmesi gereken alanlar var.", fields);
  const bad = themeContrast(out).filter((c) => !c.ok);
  if (bad.length) {
    throw new ValidationError(`Kontrast yetersiz: ${bad.map((b) => `${b.label} ${b.ratio.toFixed(1)}:1`).join(", ")} (en az 4.5:1).`, { contrast: bad.map((b) => b.label) });
  }
  return out;
}
