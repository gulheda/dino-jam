export type CreativeKind = "concept" | "color" | "sentence";
export const CREATIVE_KINDS: CreativeKind[] = ["concept", "color", "sentence"];
export const KIND_LABEL: Record<CreativeKind, string> = { concept: "Kavram", color: "Renk", sentence: "Cümle" };

/**
 * Renk seçicideki hazır kareler. Bunlar arayüz rengi değil, katılımcının seçebileceği
 * veri değerleridir (girdi olarak saklanır); bu yüzden tasarım tokenlarında değil burada durur.
 */
export const PIXEL_PALETTE: [string, string][] = [
  ["#000000", "Siyah"], ["#1D2B53", "Gece mavisi"], ["#7E2553", "Mürdüm"], ["#008751", "Orman yeşili"],
  ["#AB5236", "Kiremit"], ["#5F574F", "Kül"], ["#C2C3C7", "Gümüş"], ["#FFF1E8", "Krem"],
  ["#FF004D", "Kiraz"], ["#FFA300", "Turuncu"], ["#FFEC27", "Limon"], ["#00E436", "Neon yeşil"],
  ["#29ADFF", "Gök mavisi"], ["#83769C", "Lavanta"], ["#FF77A8", "Pembe"], ["#FFCCAA", "Şeftali"],
];

export const fieldName = (kind: CreativeKind, slot: number) => `${kind}_${slot}`;
export const HEX = /^#[0-9A-F]{6}$/;

/** Renk değeri için okunur ad; palette yoksa hex. */
export const colorName = (hex: string) => PIXEL_PALETTE.find(([h]) => h === hex)?.[1] ?? hex;
