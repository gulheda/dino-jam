/** Jüri sonuç hesabı (FR-13.3). Saf fonksiyonlar: veritabanına dokunmaz. */

export type Criterion = { name: string; weight: number };
export type TieBreak = "criteria" | "shared";
export type ScoreSheet = Record<string, number>;

export type GameTally = { gameId: string; sheets: ScoreSheet[]; votes: number };
export type RankedGame = {
  gameId: string; total: number | null; averages: Record<string, number>; juryCount: number; votes: number; place: number | null;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Σ (puan/10 × ağırlık), 0–100. */
export const weightedTotal = (s: ScoreSheet, criteria: Criterion[]) => criteria.reduce((sum, c) => sum + ((s[c.name] ?? 0) / 10) * c.weight, 0);

export function rankGames(tallies: GameTally[], criteria: Criterion[], tieBreak: TieBreak): RankedGame[] {
  const rows = tallies.map((t) => {
    const n = t.sheets.length;
    const averages: Record<string, number> = {};
    for (const c of criteria) averages[c.name] = n ? round2(t.sheets.reduce((s, x) => s + (x[c.name] ?? 0), 0) / n) : 0;
    const total = n ? round2(t.sheets.reduce((s, x) => s + weightedTotal(x, criteria), 0) / n) : null;
    return { gameId: t.gameId, total, averages, juryCount: n, votes: t.votes, place: null as number | null };
  });
  // Ayıran karşılaştırma: toplam, sonra (kural "criteria" ise) kriter sırasıyla ortalama.
  const cmp = (a: RankedGame, b: RankedGame) => {
    const d = (b.total ?? -1) - (a.total ?? -1);
    if (d !== 0 || tieBreak === "shared") return d;
    for (const c of criteria) {
      const x = (b.averages[c.name] ?? 0) - (a.averages[c.name] ?? 0);
      if (x !== 0) return x;
    }
    return 0;
  };
  rows.sort((a, b) => cmp(a, b) || a.gameId.localeCompare(b.gameId));
  // Standart yarışma sıralaması: 1, 2, 2, 4. Puanı olmayan oyun sıralanmaz.
  rows.forEach((r, i) => {
    if (r.total === null) return;
    const prev = rows[i - 1];
    r.place = prev && prev.total !== null && cmp(prev, r) === 0 ? prev.place : i + 1;
  });
  return rows;
}

export type AwardDef = { id: string; name: string; kind: "rank" | "criterion" | "special" | "public"; rank: number | null; criterion: string | null; gameId: string | null };

/** Ödül sahipleri; eşitlikte ödül paylaşılır. */
export function awardWinners(award: AwardDef, ranked: RankedGame[]): string[] {
  const scored = ranked.filter((r) => r.total !== null);
  switch (award.kind) {
    case "rank": return scored.filter((r) => r.place === award.rank).map((r) => r.gameId);
    case "criterion": {
      if (!award.criterion || scored.length === 0) return [];
      const best = Math.max(...scored.map((r) => r.averages[award.criterion!] ?? 0));
      return scored.filter((r) => (r.averages[award.criterion!] ?? 0) === best).map((r) => r.gameId);
    }
    case "special": return award.gameId && ranked.some((r) => r.gameId === award.gameId) ? [award.gameId] : [];
    case "public": {
      const best = Math.max(0, ...ranked.map((r) => r.votes));
      return best === 0 ? [] : ranked.filter((r) => r.votes === best).map((r) => r.gameId);
    }
  }
}
