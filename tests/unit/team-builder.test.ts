import { describe, expect, it } from "vitest";
import { buildTeams, type Skill } from "@/lib/team-builder";

const people = (spec: Partial<Record<Skill | "none", number>>) => {
  const out: { userId: string; skill: Skill | null }[] = [];
  for (const [k, n] of Object.entries(spec)) for (let i = 0; i < (n ?? 0); i++) out.push({ userId: `${k}-${i}`, skill: k === "none" ? null : (k as Skill) });
  return out;
};
const rule = { minSize: 3, maxSize: 5, minDesigners: 1 };

describe("takım dağıtım algoritması (FR-10.1)", () => {
  it("boyutlar [min, max] içinde, en fazla 1 fark; her takımda en az bir tasarımcı; herkes tam bir kez", () => {
    for (const n of [3, 7, 11, 23, 40]) {
      const ps = people({ designer: Math.ceil(n / 4), developer: Math.floor(n / 2), artist: n - Math.ceil(n / 4) - Math.floor(n / 2) });
      const r = buildTeams(ps, rule, 42);
      expect(r.ok, `n=${n}`).toBe(true);
      if (!r.ok) continue;
      const sizes = r.teams.map((t) => t.members.length);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      expect(sizes.every((s) => s >= 3 && s <= 5)).toBe(true);
      expect(r.teams.every((t) => t.members.filter((m) => m.skill === "designer").length >= 1)).toBe(true);
      const ids = r.teams.flatMap((t) => t.members.map((m) => m.userId));
      expect(new Set(ids).size).toBe(n);
      expect(ids.length).toBe(n);
    }
  });

  it("beceriler dengeli dağılır: bir beceri takımlar arasında en fazla 1 fark", () => {
    const r = buildTeams(people({ designer: 4, developer: 8, artist: 4, audio: 4 }), rule, 7);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    for (const skill of ["designer", "developer", "artist", "audio"] as const) {
      const c = r.teams.map((t) => t.members.filter((m) => m.skill === skill).length);
      expect(Math.max(...c) - Math.min(...c), skill).toBeLessThanOrEqual(1);
    }
  });

  it("aynı tohum aynı sonucu, farklı tohum farklı dağıtımı verir; adlar benzersiz", () => {
    const ps = people({ designer: 5, developer: 10, artist: 5 });
    const a = buildTeams(ps, rule, 123); const b = buildTeams(ps, rule, 123); const c = buildTeams(ps, rule, 124);
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
    if (a.ok) expect(new Set(a.teams.map((t) => t.name)).size).toBe(a.teams.length);
  });

  it("çok sayıda takımda adlar tükenince numaralanır", () => {
    const r = buildTeams(people({ designer: 60, developer: 60 }), { minSize: 1, maxSize: 2, minDesigners: 1 }, 1);
    expect(r.ok).toBe(true);
    if (r.ok) expect(new Set(r.teams.map((t) => t.name)).size).toBe(60);
  });

  it("katılımcı yoksa ya da boyut kuralı karşılanamıyorsa neden açıklanır", () => {
    expect(buildTeams([], rule, 1)).toEqual({ ok: false, reason: expect.stringContaining("katılımcı yok") });
    const r = buildTeams(people({ designer: 2 }), rule, 1);
    expect(r).toEqual({ ok: false, reason: expect.stringContaining("en az 3") });
  });

  it("AT-10 birim: tasarımcı yetersizse takım üretilmez, kaç gerektiği ve kaç olduğu söylenir", () => {
    const r = buildTeams(people({ designer: 1, developer: 9 }), rule, 1); // 10 kişi → 2 takım → 2 tasarımcı gerekir
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("2 takım için en az 2 tasarımcı gerekir; şu an 1 tasarımcı var. Katılımcıların jam rollerini güncelle ya da Ayarlar'da takım başına tasarımcı sayısını düşür.");
    expect(buildTeams(people({ designer: 1, developer: 9 }), { ...rule, minDesigners: 0 }, 1).ok).toBe(true);
  });
});
