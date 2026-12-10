import type { CreativeKind } from "./creative";

export interface DrawInput { id: string; authorId: string; kind: CreativeKind }
export interface DrawTeam { id: string; memberIds: string[] }

const ORDER: CreativeKind[] = ["concept", "color", "sentence"];

/**
 * Takım sandıklarını doldurur. Kurallar:
 * - Takım kendi üyelerinin yazdığı girdiyi almaz; bir takıma aynı girdi iki kez düşmez.
 * - Turlar halinde dağıtılır (her turda her takıma bir girdi), tür sırası kavram → renk → cümle.
 * - En az kullanılmış girdi seçilir: havuz yeterse her girdi en çok bir takıma gider.
 * - Uygun girdi kalmazsa takımın sandığı eksik kalır.
 */
export function drawChests(inputs: DrawInput[], teams: DrawTeam[], perTeam: number, rng: () => number = Math.random): Map<string, string[]> {
  const out = new Map(teams.map((t) => [t.id, [] as string[]]));
  const uses = new Map(inputs.map((i) => [i.id, 0]));
  const order = shuffle([...teams], rng);
  for (let round = 0; round < perTeam; round++) {
    const want = ORDER[round % ORDER.length];
    for (const t of order) {
      const members = new Set(t.memberIds);
      const got = out.get(t.id)!;
      const ok = inputs.filter((i) => !members.has(i.authorId) && !got.includes(i.id));
      const pool = ok.some((i) => i.kind === want) ? ok.filter((i) => i.kind === want) : ok;
      if (pool.length === 0) continue;
      const least = Math.min(...pool.map((i) => uses.get(i.id)!));
      const best = pool.filter((i) => uses.get(i.id) === least);
      const pick = best[Math.floor(rng() * best.length)]!;
      got.push(pick.id);
      uses.set(pick.id, least + 1);
    }
  }
  return out;
}

function shuffle<T>(a: T[], rng: () => number): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
