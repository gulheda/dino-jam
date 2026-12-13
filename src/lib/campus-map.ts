/**
 * SCR-02 Piksel Kampüs Haritası modeli (saf TS, sunucu ve istemci ortak). 20×12 karo;
 * binalar dikdörtgen engel, her binanın yürünebilir tek kapı karosu var.
 */
export const COLS = 20;
export const ROWS = 12;

export type Tile = { x: number; y: number };
export type PlaceId = "kule" | "baun" | "teknokent" | "park" | "arsiv";
export type Place = { id: PlaceId; name: string; rect: Tile & { w: number; h: number }; door: Tile };

/** Afişteki kampüsün yukarıdan bakışlı karşılığı. Kapılar ana yola (y = 7) bakar. */
export const PLACES: readonly Place[] = [
  { id: "kule", name: "Saat Kulesi", rect: { x: 1, y: 1, w: 3, h: 5 }, door: { x: 2, y: 6 } },
  { id: "baun", name: "BAÜN binası", rect: { x: 6, y: 2, w: 5, h: 4 }, door: { x: 8, y: 6 } },
  { id: "teknokent", name: "Teknokent", rect: { x: 13, y: 1, w: 6, h: 5 }, door: { x: 15, y: 6 } },
  { id: "park", name: "Park", rect: { x: 1, y: 9, w: 6, h: 3 }, door: { x: 4, y: 8 } },
  { id: "arsiv", name: "Arşiv kapısı", rect: { x: 15, y: 9, w: 4, h: 2 }, door: { x: 16, y: 8 } },
];

/** Süs ağaçları (engel). */
export const TREES: readonly Tile[] = [
  { x: 0, y: 2 }, { x: 5, y: 1 }, { x: 11, y: 2 }, { x: 12, y: 4 }, { x: 19, y: 7 }, { x: 9, y: 10 }, { x: 11, y: 9 }, { x: 13, y: 11 }, { x: 19, y: 11 },
];

/** Dino'nun başlangıcı: ana yolun ortası. */
export const START: Tile = { x: 10, y: 7 };

export const ROAD_Y = 7;

const inRect = (t: Tile, r: Place["rect"]) => t.x >= r.x && t.x < r.x + r.w && t.y >= r.y && t.y < r.y + r.h;
export const inside = (t: Tile) => t.x >= 0 && t.y >= 0 && t.x < COLS && t.y < ROWS;
export const placeAt = (t: Tile) => PLACES.find((p) => inRect(t, p.rect)) ?? null;
export const isTree = (t: Tile) => TREES.some((s) => s.x === t.x && s.y === t.y);
export const walkable = (t: Tile) => inside(t) && !placeAt(t) && !isTree(t);
export const doorAt = (t: Tile) => PLACES.find((p) => p.door.x === t.x && p.door.y === t.y) ?? null;

export type Dir = "up" | "down" | "left" | "right";
const D: Record<Dir, Tile> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

/** Tek adım: harita dışına ya da engele çıkılmaz (yerinde kalır). */
export function step(t: Tile, dir: Dir): Tile {
  const n = { x: t.x + D[dir].x, y: t.y + D[dir].y };
  return walkable(n) ? n : t;
}

/**
 * Tıklanan karoya yol (başlangıç hariç, hedef dahil). Bina karosuna tıklanırsa binanın kapısına,
 * ağaca tıklanırsa en yakın yürünebilir karoya gidilir. Ulaşılamazsa boş dizi.
 */
export function findPath(from: Tile, target: Tile): Tile[] {
  if (!inside(target)) return [];
  let goal = target;
  const building = placeAt(target);
  if (building) goal = building.door;
  else if (!walkable(target)) {
    // Ağaç: komşulardan yürünebilir olan ve başlangıca en yakın olan
    const around = (Object.keys(D) as Dir[]).map((d) => ({ x: target.x + D[d].x, y: target.y + D[d].y })).filter(walkable);
    if (!around.length) return [];
    goal = around.sort((a, b) => Math.abs(a.x - from.x) + Math.abs(a.y - from.y) - (Math.abs(b.x - from.x) + Math.abs(b.y - from.y)))[0]!;
  }
  if (goal.x === from.x && goal.y === from.y) return [];
  const key = (t: Tile) => t.y * COLS + t.x;
  const prev = new Map<number, number>([[key(from), -1]]);
  const queue: Tile[] = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur.x === goal.x && cur.y === goal.y) break;
    for (const d of Object.values(D)) {
      const n = { x: cur.x + d.x, y: cur.y + d.y };
      if (!walkable(n) || prev.has(key(n))) continue;
      prev.set(key(n), key(cur));
      queue.push(n);
    }
  }
  if (!prev.has(key(goal))) return [];
  const path: Tile[] = [];
  for (let k = key(goal); k !== key(from); k = prev.get(k)!) path.unshift({ x: k % COLS, y: Math.floor(k / COLS) });
  return path;
}

// ── Kapı içerikleri (harita kartı ve düz liste aynı kaynaktan) ─────────────
export type MapInfo = {
  event: { name: string; slug: string } | null;
  activeStage: { code: string; title: string } | null;
  nextMilestone: { label: string; at: string } | null;
  latestNews: { title: string } | null;
  sessions: number; games: number; media: number;
  results: { slug: string } | null;
  archived: { slug: string; name: string; year: number }[];
};
export type PlaceLink = { href: string; label: string; login?: boolean };
export type PlaceCard = { id: PlaceId; name: string; blurb: string; info: string; links: PlaceLink[]; locked?: boolean };

export function placeCards(d: MapInfo): PlaceCard[] {
  return [
    {
      id: "kule", name: "Saat Kulesi", blurb: "Takvim, geri sayım ve duyurular.",
      info: d.event ? [d.activeStage ? `Şu an: ${d.activeStage.title}` : d.event.name, d.latestNews ? `Son duyuru: ${d.latestNews.title}` : null].filter(Boolean).join(" · ") : "Yeni etkinlik yakında duyurulacak.",
      links: [{ href: "/#etkinlik", label: "Etkinlik takvimi" }, { href: "/bildirimler", label: "Duyurular", login: true }],
    },
    {
      id: "baun", name: "BAÜN binası", blurb: "Eğitim programı, eğitmenler ve materyaller.",
      info: d.sessions ? `${d.sessions} eğitim oturumu planlandı.` : "Eğitim programı yakında.",
      links: [{ href: "/egitim", label: "Eğitim takvimi", login: true }],
    },
    {
      id: "teknokent", name: "Teknokent", blurb: "Jam arenası, takımlar, oyun galerisi ve sonuçlar.",
      info: d.games ? `${d.games} oyun yayında.` : "Oyunlar jam bitince burada.",
      links: [
        { href: "/oyunlar", label: "Oyun galerisi" },
        ...(d.results ? [{ href: `/sonuclar/${d.results.slug}`, label: "Sonuçlar" }] : []),
        { href: "/jam", label: "Jam arenası", login: true }, { href: "/takim", label: "Takımım", login: true },
      ],
    },
    {
      id: "park", name: "Park", blurb: "Medya duvarı: kamptan fotoğraf ve videolar.",
      info: d.media ? `${d.media} paylaşım duvarda.` : "Duvar boş; ilk kareyi sen paylaş.",
      links: [{ href: "/medya", label: "Medya duvarı" }, { href: "/medya/canli", label: "Canlı duvar" }],
    },
    {
      id: "arsiv", name: "Arşiv kapısı", blurb: "Geçmiş yıllar, her biri kendi temasıyla.",
      info: d.archived.length ? `${d.archived.length} yıl kayıtlı.` : "Henüz arşivlenmiş etkinlik yok.",
      links: [{ href: "/arsiv", label: "Arşiv kapısı" }, ...d.archived.slice(0, 3).map((a) => ({ href: `/arsiv/${a.slug}`, label: a.name }))],
    },
  ];
}
