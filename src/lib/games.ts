export const GAME_STATUS_LABEL = { draft: "TASLAK", submitted: "KESİNLEŞTİ", published: "YAYINDA" } as const;
export const GAME_STATUS_BADGE = { draft: "badge--muted", submitted: "badge--neon", published: "badge--neon" } as const;
export const BUILD_LABEL = { html: "HTML", zip: "ZIP paketi", link: "Bağlantı" } as const;
export const slotName = (n: number) => `SLOT ${String(n).padStart(2, "0")}`;
export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
