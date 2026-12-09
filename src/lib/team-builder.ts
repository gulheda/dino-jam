/** Takım dağıtımı (FR-10.1/10.2). Saf ve tohumlu: aynı girdi + tohum → aynı sonuç (ön izleme = kayıt). */
export type Skill = "developer" | "designer" | "artist" | "audio";
export type Person = { userId: string; skill: Skill | null };
export type Rule = { minSize: number; maxSize: number; minDesigners: number };
export type BuildResult = { ok: true; teams: { name: string; members: Person[] }[] } | { ok: false; reason: string };

export const TEAM_NAMES = ["Raptor", "Stego", "Trike", "Ptera", "Bronto", "Ankylo", "Spino", "Dilo", "Pachy", "Iguano", "Parasau", "Allo", "Compy", "Gallimi", "Bary", "Carno", "Diplo", "Kentro", "Maia", "Oviraptor"];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(xs: T[], rnd: () => number) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function teamName(i: number) {
  const base = TEAM_NAMES[i % TEAM_NAMES.length]!;
  const round = Math.floor(i / TEAM_NAMES.length);
  return round === 0 ? base : `${base} ${round + 1}`;
}

export function buildTeams(people: Person[], rule: Rule, seed: number): BuildResult {
  const n = people.length;
  if (n === 0) return { ok: false, reason: "Takım kurulacak katılımcı yok. Kabul edilip katılımını onaylayanlar burada görünür." };
  const k = Math.ceil(n / rule.maxSize);
  if (k * rule.minSize > n) return { ok: false, reason: `${n} katılımcıyla takım başına en az ${rule.minSize}, en çok ${rule.maxSize} kişi kuralına uygun takım kurulamaz. Ayarlar'da takım boyutunu değiştir.` };
  const designers = people.filter((p) => p.skill === "designer").length;
  const need = k * rule.minDesigners;
  if (designers < need) return { ok: false, reason: `${k} takım için en az ${need} tasarımcı gerekir; şu an ${designers} tasarımcı var. Katılımcıların jam rollerini güncelle ya da Ayarlar'da takım başına tasarımcı sayısını düşür.` };

  const rnd = mulberry32(seed);
  const teams = Array.from({ length: k }, (_, i) => ({ name: teamName(i), members: [] as Person[] }));
  const order = shuffle(teams.map((_, i) => i), rnd);
  const pool = shuffle(people, rnd);
  const ds = pool.filter((p) => p.skill === "designer");
  // 1) Zorunlu tasarımcılar sırayla.
  let di = 0;
  for (let r = 0; r < rule.minDesigners; r++) for (const t of order) teams[t]!.members.push(ds[di++]!);
  // 2) Kalanlar beceri gruplarına göre: en küçük takıma, eşitlikte o beceriden en az olana.
  const rest = pool.filter((p) => !(p.skill === "designer" && ds.indexOf(p) < di));
  const groups: (Skill | null)[] = ["developer", "artist", "audio", "designer", null];
  for (const g of groups) {
    for (const p of rest.filter((x) => x.skill === g)) {
      let best = -1;
      for (const t of order) {
        const tm = teams[t]!;
        if (tm.members.length >= rule.maxSize) continue;
        if (best < 0) { best = t; continue; }
        const b = teams[best]!;
        const cnt = (x: typeof tm) => x.members.filter((m) => m.skill === g).length;
        if (tm.members.length < b.members.length || (tm.members.length === b.members.length && cnt(tm) < cnt(b))) best = t;
      }
      teams[best]!.members.push(p);
    }
  }
  return { ok: true, teams };
}
