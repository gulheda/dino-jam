import { DINO_BODY, DINO_LEGS } from "@/components/ui/Dino";

/**
 * SCR-01 3B kampüs dünyası: voxel (kutu) modeller. Saf veri; Three.js'e bağımlı değil (test edilebilir).
 * Birim: 1 = bir voxel. x sağa, y yukarı, z kameraya doğru. Kutunun (x, y, z) köşesi en küçük köşedir.
 * Renkler tasarım tokenlarının adıdır (`--color-<ad>`); çizici CSS'ten okur, sabit hex yok.
 */
export type ColorKey =
  | "brick" | "brick-dark" | "brick-light" | "dome" | "concrete" | "concrete-dark" | "tower-dark" | "beige"
  | "grass" | "grass-light" | "leaf-dark" | "pine" | "window" | "window-lit" | "flag" | "paper"
  | "mascot-white" | "mascot-shade" | "mascot-ink" | "accent-neon" | "accent-cyan" | "bg-night" | "bg-sky" | "line"
  | "maroon" | "trophy" | "bg-sky-light" | "text-muted";

export interface Box { x: number; y: number; z: number; w: number; h: number; d: number; c: ColorKey }

/** Kendi ışığını yayan renkler (gece sahnesinde pencere, devre, saat kadranı). */
export const EMISSIVE: Partial<Record<ColorKey, number>> = { "window-lit": 0.9, "accent-neon": 1, "accent-cyan": 0.8, paper: 0.35, flag: 0.15 };

export type LegFrame = keyof typeof DINO_LEGS;

export interface World {
  boxes: Box[];
  dino: { body: Box[]; eye: Box[]; legs: Record<LegFrame, Box[]>; depth: number };
  /** Bayrağın dalgalanan sütunları; çizici z'yi oynatır. */
  flag: Box[];
  /** Ön yüzdeki saat kadranının merkezi; akrep ve yelkovanı çizici gerçek saate göre döndürür. */
  clock: { x: number; y: number; z: number; r: number };
  /** Sahnenin yatay sınırı: kamera bu genişliği kadraja sığdırır. */
  halfWidth: number;
  /** Gökyüzündeki ay (yerel koordinat; çizici konumlar ve ölçekler). */
  moon: Box[];
}

/** Aşama işaretlerinin (ışık sütunu + dönen elmas) yeri: Saat Kulesi, Rektörlük, Teknokent tepesi. */
export const BEACON_SPOTS: readonly [number, number, number][] = [[-48, 62, -12], [0, 53, -27], [46, 30, -8]];

/** Yürüyen öğrenci figürü: bacaklar (iki), gövde, kafa. Yerel koordinat, ayaklar y=0. */
export function person(shirt: ColorKey): { legs: Box[]; body: Box[] } {
  return {
    legs: [box(-0.65, 0, -0.3, 0.55, 1.5, 0.6, "tower-dark"), box(0.1, 0, -0.3, 0.55, 1.5, 0.6, "tower-dark")],
    body: [box(-0.7, 1.5, -0.4, 1.4, 1.8, 0.8, shirt), box(-0.5, 3.3, -0.5, 1, 1, 1, "beige"), box(-0.5, 4.05, -0.5, 1, 0.3, 1, "mascot-ink")],
  };
}

/** Voxel bulut: üst üste binen basık kutular. */
export function cloud(r: () => number): Box[] {
  const out: Box[] = [];
  const n = 3 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const w = 8 + r() * 10, h = 2 + r() * 2.5, d = 5 + r() * 4;
    out.push(box(i * 5 - n * 2.5 + r() * 2, r() * 2.5, -d / 2, w, h, d, "bg-sky-light"));
  }
  return out;
}

/** Tekrarlanabilir rastgele (mulberry32): aynı tohumla her çizimde aynı dünya. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: ColorKey): Box => ({ x, y, z, w, h, d, c });

// ── Dino: 2B sprite'tan derinlik verilmiş voxel ───────────

const DINO_COLOR: Record<string, ColorKey> = { w: "mascot-white", h: "mascot-white", s: "mascot-shade", k: "mascot-ink" };
const DINO_ROWS = DINO_BODY.length + 4;

/** Sprite satırlarını yatay koşulara (aynı renkte ardışık pikseller) böler; her koşu bir kutu. */
export function spriteToBoxes(rows: string[], rowOffset: number, depth: number): { body: Box[]; eye: Box[] } {
  const body: Box[] = [];
  const eye: Box[] = [];
  rows.forEach((row, r) => {
    const y = DINO_ROWS - 1 - (r + rowOffset);
    let x = 0;
    while (x < row.length) {
      const ch = row[x]!;
      if (ch === ".") { x++; continue; }
      let end = x;
      while (end < row.length && row[end] === ch) end++;
      const b = box(x - 12, y, -depth / 2, end - x, 1, depth, DINO_COLOR[ch] ?? "mascot-white");
      (ch === "k" ? eye : body).push(b);
      x = end;
    }
  });
  return { body, eye };
}

function dino(depth = 5) {
  const { body, eye } = spriteToBoxes(DINO_BODY, 0, depth);
  const legs = Object.fromEntries(
    (Object.keys(DINO_LEGS) as LegFrame[]).map((k) => [k, spriteToBoxes(DINO_LEGS[k], DINO_BODY.length, depth - 1).body]),
  ) as Record<LegFrame, Box[]>;
  return { body, eye, legs, depth };
}

// ── Binalar ───────────────────────────────────────────────

/** Ön yüze (z = front) pencere ızgarası; ~%35 yanık. */
function windows(out: Box[], r: () => number, x0: number, x1: number, y0: number, floors: number, floorH: number, front: number, step = 2.2, w = 1.3, h = 1.5) {
  for (let f = 0; f < floors; f++) {
    for (let x = x0; x + w <= x1 + 0.01; x += step) {
      out.push(box(x, y0 + f * floorH, front, w, h, 0.25, r() < 0.35 ? "window-lit" : "window"));
    }
  }
}

/** BAÜN rektörlük binası: iki kanat, camlı orta kule, iki sütun, tuğla giriş, merdiven, bayrak. */
function rectorate(out: Box[], flag: Box[], r: () => number) {
  const z = -32, d = 10, front = z + d;
  // Kanatlar
  for (const [x0, x1] of [[-34, -11], [11, 34]] as const) {
    out.push(box(x0, 0, z, x1 - x0, 20, d, "concrete"));
    out.push(box(x0 - 0.4, 20, z - 0.4, x1 - x0 + 0.8, 0.8, d + 0.8, "concrete-dark"));
    windows(out, r, x0 + 1, x1 - 1, 2.4, 6, 3, front);
  }
  // Sütunlar
  for (const x of [-10.5, 8.5]) {
    out.push(box(x, 0, z + 4, 2, 29, 2, "beige"));
    out.push(box(x - 0.3, 29, z + 3.7, 2.6, 1.4, 2.6, "concrete"));
  }
  // Orta kule: yatay cam bantlar
  out.push(box(-7.5, 0, z - 1, 15, 34, d + 1, "concrete"));
  for (let y = 2; y < 33; y += 2.6) out.push(box(-6.8, y, front, 13.6, 1.5, 0.25, r() < 0.3 ? "window-lit" : "window"));
  out.push(box(-8, 34, z - 1.5, 16, 0.8, d + 2, "concrete-dark"));
  out.push(box(-4, 34.8, z + 2, 8, 2, 5, "concrete"));
  // Bayrak direği ve dalgalanan bayrak (sütunlar)
  out.push(box(-0.2, 36.8, z + 4.3, 0.4, 10, 0.4, "tower-dark"));
  for (let i = 0; i < 7; i++) flag.push(box(0.2 + i * 0.8, 42.6, z + 4.4, 0.8, 3.6, 0.2, "flag"));
  // Ay-yıldız (beyaz): bayrağın sabit parçası değil, dalgalanma ile birlikte hareket etmesin diye sütuna gömülü küçük kutular
  flag.push(box(1.6, 43.8, z + 4.3, 0.8, 1.2, 0.4, "paper"));
  flag.push(box(2.8, 44.2, z + 4.3, 0.5, 0.5, 0.4, "paper"));
  // Tuğla giriş
  out.push(box(-5.5, 0, front, 11, 9.5, 1.6, "brick"));
  out.push(box(-4.3, 0, front + 1.6, 8.6, 7.8, 0.2, "tower-dark"));
  for (let x = -3.6; x < 4; x += 1.8) out.push(box(x, 0.4, front + 1.7, 0.9, 6.6, 0.15, "window-lit"));
  // Merdiven
  for (let i = 0; i < 4; i++) out.push(box(-9 + i, 0, front + 1.6 + i * 1.3, 18 - i * 2, 1.6 - i * 0.4, 1.3, "concrete"));
}

/** Balıkesir Saat Kulesi: taş kaide, tuğla gövde, taş kuşaklar, kemerli pencereler, saat, çan katı, mavi kubbe. */
function clockTower(out: Box[], r: () => number) {
  const cx = -48, cz = -12, w = 8;
  const x0 = cx - w / 2, z0 = cz - w / 2, front = z0 + w;
  out.push(box(x0 - 1, 0, z0 - 1, w + 2, 3, w + 2, "beige"));
  out.push(box(x0, 3, z0, w, 36, w, "brick"));
  // Tuğla dokusu: rastgele koyu tuğlalar (ön ve yan yüz)
  for (let y = 4; y < 38; y += 1.2) {
    for (let x = x0 + 0.3; x < x0 + w - 1; x += 1.6) if (r() < 0.18) out.push(box(x, y, front, 1.4, 0.5, 0.1, r() < 0.5 ? "brick-dark" : "brick-light"));
  }
  for (const y of [12, 22, 31]) out.push(box(x0 - 0.4, y, z0 - 0.4, w + 0.8, 0.8, w + 0.8, "beige"));
  // Kemerli pencereler (ön + sağ yan)
  for (const y of [5.5, 14.5]) {
    out.push(box(cx - 0.9, y, front, 1.8, 4.5, 0.2, "tower-dark"));
    out.push(box(cx - 0.5, y + 4.5, front, 1, 0.6, 0.2, "tower-dark"));
    out.push(box(x0 + w, y, cz - 0.9, 0.2, 4.5, 1.8, "tower-dark"));
  }
  // Saat kadranları: ön ve sağ yan
  out.push(box(cx - 2.4, 24.2, front, 4.8, 4.8, 0.3, "paper"));
  out.push(box(cx - 2.8, 23.8, front - 0.05, 5.6, 5.6, 0.3, "beige"));
  out.push(box(x0 + w, 24.2, cz - 2.4, 0.3, 4.8, 4.8, "paper"));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    out.push(box(cx + Math.sin(a) * 1.95 - 0.15, 26.6 + Math.cos(a) * 1.95 - 0.15, front + 0.3, 0.3, 0.3, 0.1, "mascot-ink"));
  }
  // Çan katı: köşe sütunları + karanlık iç
  out.push(box(x0 + 0.8, 39, z0 + 0.8, w - 1.6, 6, w - 1.6, "tower-dark"));
  for (const [px, pz] of [[x0, z0], [x0 + w - 1.4, z0], [x0, z0 + w - 1.4], [x0 + w - 1.4, z0 + w - 1.4]] as const) out.push(box(px, 39, pz, 1.4, 6, 1.4, "brick"));
  out.push(box(x0 - 0.6, 45, z0 - 0.6, w + 1.2, 0.8, w + 1.2, "beige"));
  // Basamaklı mavi kubbe ve tepelik
  [[7, 1.6], [5.6, 1.4], [4, 1.2], [2.4, 1]].reduce((y, [s, h]) => { out.push(box(cx - s! / 2, y, cz - s! / 2, s!, h!, s!, "dome")); return y + h!; }, 45.8);
  out.push(box(cx - 0.25, 51, cz - 0.25, 0.5, 4, 0.5, "tower-dark"));
  out.push(box(cx - 0.5, 55, cz - 0.5, 1, 1, 1, "flag"));
}

/** Balıkesir Teknokent: kaydırmalı katlar, koyu cam, bej çerçeve, yanında bej kule, neon tabela. */
function teknokent(out: Box[], r: () => number) {
  const x0 = 32, w = 26, z = -14, d = 11, floorH = 4.4;
  for (let f = 0; f < 4; f++) {
    const off = f % 2 === 0 ? 0 : 1.6;
    const y = 2 + f * floorH;
    out.push(box(x0 + off, y, z, w, floorH - 0.8, d, "tower-dark"));
    out.push(box(x0 + off - 0.4, y + floorH - 0.8, z - 0.4, w + 0.8, 0.8, d + 0.8, "beige"));
    for (let x = x0 + off + 0.8; x < x0 + off + w - 1.6; x += 2.1) out.push(box(x, y + 0.7, z + d, 1.6, 2, 0.25, r() < 0.4 ? "window-lit" : r() < 0.15 ? "accent-cyan" : "window"));
  }
  out.push(box(x0 + 1, 0, z + 1, w - 2, 2, d - 2, "tower-dark"));
  out.push(box(x0 + w + 1, 0, z - 1, 4, 20, d + 1, "beige"));
  // Tabela: koyu bant + neon çizgi
  out.push(box(x0 + 3, 0.2, z + d + 0.3, 15, 1.6, 0.4, "tower-dark"));
  out.push(box(x0 + 3.6, 0.9, z + d + 0.75, 13.8, 0.25, 0.1, "accent-neon"));
}

// ── Doğa ve zemin ─────────────────────────────────────────

function roundTree(out: Box[], x: number, z: number, s = 1) {
  out.push(box(x - 0.4 * s, 0, z - 0.4 * s, 0.8 * s, 3 * s, 0.8 * s, "brick-dark"));
  out.push(box(x - 1.8 * s, 2.6 * s, z - 1.8 * s, 3.6 * s, 0.8 * s, 3.6 * s, "leaf-dark"));
  out.push(box(x - 2 * s, 3.4 * s, z - 2 * s, 4 * s, 2.4 * s, 4 * s, "grass"));
  out.push(box(x - 1.3 * s, 5.8 * s, z - 1.3 * s, 2.6 * s, 1.4 * s, 2.6 * s, "grass-light"));
}

function pine(out: Box[], x: number, z: number, s = 1) {
  out.push(box(x - 0.3 * s, 0, z - 0.3 * s, 0.6 * s, 1.6 * s, 0.6 * s, "brick-dark"));
  [3.6, 2.8, 2, 1.2, 0.6].forEach((wd, i) => out.push(box(x - (wd * s) / 2, (1.4 + i * 1.6) * s, z - (wd * s) / 2, wd * s, 1.7 * s, wd * s, "pine")));
}

/** Devre çizgili zemin: Manhattan izler + uç noktalarda pedler. Dino'nun durduğu yer boş kalır. */
function circuits(out: Box[], r: () => number) {
  for (let i = 0; i < 26; i++) {
    let x = Math.round((r() * 2 - 1) * 70);
    let z = Math.round(2 + r() * 34);
    out.push(box(x - 0.6, 0, z - 0.6, 1.2, 0.12, 1.2, "accent-neon"));
    const segs = 2 + Math.floor(r() * 3);
    for (let s = 0; s < segs; s++) {
      const len = 4 + Math.round(r() * 12);
      const horizontal = s % 2 === 0;
      const dir = r() < 0.5 ? -1 : 1;
      const nx = horizontal ? Math.max(-68, Math.min(68, x + dir * len)) : x;
      const nz = horizontal ? z : Math.max(1, Math.min(40, z + dir * len));
      const bx = Math.min(x, nx), bz = Math.min(z, nz);
      // Dino'nun ayak bastığı alanı kesen izleri atla
      if (!(bx < 14 && bx + Math.abs(nx - x) > -14 && bz < 18 && bz + Math.abs(nz - z) > 6)) {
        out.push(horizontal ? box(bx, 0, z - 0.18, Math.abs(nx - x) + 0.36, 0.08, 0.36, "accent-cyan") : box(x - 0.18, 0, bz, 0.36, 0.08, Math.abs(nz - z) + 0.36, "accent-cyan"));
      }
      x = nx; z = nz;
    }
    out.push(box(x - 0.45, 0, z - 0.45, 0.9, 0.12, 0.9, "accent-neon"));
  }
}

/** Voxel ay: piksel daire + birkaç krater. */
function moon(): Box[] {
  const out: Box[] = [];
  const R = 6;
  for (let y = -R; y < R; y++) for (let x = -R; x < R; x++) {
    if ((x + 0.5) ** 2 + (y + 0.5) ** 2 > R * R) continue;
    const crater = (x === -2 && y === 1) || (x === 2 && y === -2) || (x === 1 && y === 3) || (x === -3 && y === -3);
    out.push(box(x, y, 0, 1, 1, 1, crater ? "beige" : "paper"));
  }
  return out;
}

export function buildWorld(seed = 2027): World {
  const r = rng(seed);
  const boxes: Box[] = [];
  const flag: Box[] = [];
  // Zemin: gece mavisi plaza + binaların önünde çim
  boxes.push(box(-400, -1, -220, 800, 1, 700, "bg-night"));
  boxes.push(box(-60, 0, -40, 124, 0.3, 26, "grass"));
  for (let x = -60; x < 64; x += 4) boxes.push(box(x, 0.3, -15, 2, 0.12, 1, "grass-light"));
  // Merdivenden Dino'ya yürüyüş yolu
  boxes.push(box(-5, 0, -14, 10, 0.18, 22, "concrete-dark"));
  rectorate(boxes, flag, r);
  clockTower(boxes, r);
  teknokent(boxes, r);
  for (const [x, z, s] of [[-27, -17, 1], [-19, -16, 0.9], [19, -16, 0.9], [27, -17, 1], [-38, -4, 1.1], [30, 2, 1], [62, 1, 1.2], [-64, 4, 1.2], [-58, -20, 1], [16, 8, 0.8], [-16, 10, 0.8]] as const) roundTree(boxes, x, z, s);
  for (const [x, z, s] of [[-36, -22, 1.1], [-31, -20, 1], [31, -20, 1], [36, -22, 1.1], [-56, -6, 1.2], [66, -10, 1.3], [24, -2, 0.9]] as const) pine(boxes, x, z, s);
  circuits(boxes, r);
  // Ufuk: sisin içinde kalan uzak tepe ve şehir silueti
  for (let x = -260; x < 260; x += 6 + Math.floor(r() * 8)) {
    const w = 8 + r() * 14, h = 4 + r() * (Math.abs(x) < 90 ? 10 : 22);
    boxes.push(box(x, 0, -150 - r() * 30, w, h, 10, r() < 0.5 ? "bg-sky" : "concrete-dark"));
  }
  return { boxes, dino: dino(), flag, clock: { x: -48, y: 26.6, z: -7.6, r: 1.9 }, halfWidth: 72, moon: moon() };
}
