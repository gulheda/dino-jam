export const STATE_LABEL = { upcoming: ["YAKLAŞIYOR", "badge--cyan"], now: ["ŞİMDİ", "badge--neon"], done: ["TAMAMLANDI", "badge--muted"] } as const;
const tz = "Europe/Istanbul";
export const dayKey = (d: Date) => d.toLocaleDateString("tr-TR", { timeZone: tz, weekday: "long", day: "numeric", month: "long" });
export const hhmm = (d: Date) => d.toLocaleTimeString("tr-TR", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
export const fmtBytes = (n: number | null) => (n === null ? "" : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
export const TRAINING_ROLES = ["participant", "instructor", "assistant_instructor", "organizer"] as const;
