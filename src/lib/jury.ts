export const AWARD_KIND_LABEL = { rank: "SIRALAMA", criterion: "KRİTER", special: "ÖZEL", public: "HALKIN FAVORİSİ" } as const;

export function describeAward(a: { kind: keyof typeof AWARD_KIND_LABEL; rank: number | null; criterion: string | null }) {
  if (a.kind === "rank") return `${a.rank}. sıradaki oyun`;
  if (a.kind === "criterion") return `"${a.criterion}" ortalaması en yüksek oyun`;
  if (a.kind === "special") return "Organizatörün seçtiği oyun";
  return "En çok oyu alan yayındaki oyun";
}
