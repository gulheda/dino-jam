const LABELS = {
  draft: ["TASLAK", "muted"], published: ["YAYINDA", "neon"], archived: ["ARŞİV", "brick"],
  pending: ["BEKLİYOR", "cyan"], approved: ["ONAYLANDI", "grass"], paid: ["ÖDENDİ", "grass"],
  active: ["AKTİF", "neon"], done: ["TAMAM", "grass"], upcoming: ["SIRADA", "cyan"], locked: ["KİLİTLİ", "muted"],
  rejected: ["REDDEDİLDİ", "maroon"],
} as const;

export type Status = keyof typeof LABELS;

export function StatusBadge({ status, label }: { status: Status; label?: string }) {
  const [text, tone] = LABELS[status];
  return <span className={`badge badge--${tone}`}>{label ?? text}</span>;
}
