import { count, inArray } from "drizzle-orm";
import { deflateSync } from "node:zlib";
import { randomToken } from "../auth/tokens";
import type { BlobStore } from "../storage";
import type { Db } from "./client";
import { events, mediaItems, mediaLikes, mediaTags, users } from "./schema";

// Sentetik piksel-art kareler (sanat verisi): gökyüzü, zemin, güneş, Dino ve bir bina.
type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const DINO = ["..####", "..#.##", "..####", "#.##..", "#####.", ".####.", ".#..#."];

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(b: Uint8Array) { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(12 + data.length);
  const v = new DataView(out.buffer);
  v.setUint32(0, data.length);
  out.set(Buffer.from(type, "latin1"), 4);
  out.set(data, 8);
  v.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

export function pixelScene(opts: { sky: string; ground: string; sun: string; building: string; dinoX: number; seed: number }) {
  const W = 32, H = 24, S = 10;
  const grid: RGB[][] = Array.from({ length: H }, (_, y) => Array.from({ length: W }, () => hex(y >= 18 ? opts.ground : opts.sky)));
  for (let y = 3; y < 6; y++) for (let x = 24; x < 27; x++) grid[y]![x] = hex(opts.sun);
  for (let i = 0; i < 6; i++) { const sx = (opts.seed * 7 + i * 11) % W, sy = (opts.seed * 3 + i * 5) % 12; grid[sy]![sx] = hex("#F4F7FB"); }
  for (let y = 9; y < 18; y++) for (let x = 3; x < 11; x++) grid[y]![x] = hex(opts.building);
  for (let y = 11; y < 17; y += 3) for (let x = 4; x < 10; x += 2) grid[y]![x] = hex("#6FB7E8");
  DINO.forEach((row, dy) => [...row].forEach((c, dx) => { if (c === "#") grid[11 + dy]![opts.dinoX + dx] = hex("#F4F7FB"); }));
  const raw = new Uint8Array(H * S * (1 + W * S * 3));
  let o = 0;
  for (let y = 0; y < H * S; y++) {
    raw[o++] = 0;
    for (let x = 0; x < W * S; x++) { const [r, g, b] = grid[Math.floor(y / S)]![Math.floor(x / S)]!; raw[o++] = r; raw[o++] = g; raw[o++] = b; }
  }
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, W * S); v.setUint32(4, H * S); ihdr.set([8, 2, 0, 0, 0], 8);
  const parts = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", new Uint8Array(0))];
  return new Uint8Array(Buffer.concat(parts));
}

const SCENES = [
  { slug: "dino-jam-2027", caption: "Açılış sabahı: kampüs uyanıyor", album: "Açılış", tags: ["acilis", "kampus"], sky: "#163A73", ground: "#3FAF4A", sun: "#F2C14E", building: "#B8683A", dinoX: 16, status: "approved" },
  { slug: "dino-jam-2027", caption: "Teknokent'te ilk atölye", album: "Atölye", tags: ["atolye", "jam"], sky: "#1F4E95", ground: "#8E98A8", sun: "#2FD4E6", building: "#3E7FB8", dinoX: 19, status: "approved" },
  { slug: "dino-jam-2027", caption: "Gece vardiyası, kod ve kahve", album: "Jam gecesi", tags: ["jam", "gece"], sky: "#0B1A3A", ground: "#1F7A3A", sun: "#C9D3E3", building: "#2A2F3D", dinoX: 14, status: "approved" },
  { slug: "dino-jam-2027", caption: "Saat kulesinin önünde takım fotoğrafı", album: "Açılış", tags: ["takim"], sky: "#2B5BA0", ground: "#3FAF4A", sun: "#F0A878", building: "#C7CED8", dinoX: 21, status: "pending" },
  { slug: "dino-jam-2025", caption: "2025: ilk jamin son saati", album: "Jam gecesi", tags: ["jam"], sky: "#0B1A3A", ground: "#7E4325", sun: "#F2C14E", building: "#B8683A", dinoX: 17, status: "approved" },
  { slug: "dino-jam-2025", caption: "2025 ödül töreni", album: "Tören", tags: ["odul"], sky: "#163A73", ground: "#8C2F3A", sun: "#F2C14E", building: "#D9C3A5", dinoX: 15, status: "approved" },
] as const;

/** Medya duvarı demosu (FEAT-20). Sentetik kareler; medya varsa bir şey eklemez. Üretimde çağrılmaz. */
export async function seedMediaDemo(db: Db, store: BlobStore) {
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(mediaItems);
  if (n > 0) return false;
  const evs = await db.select({ id: events.id, slug: events.slug }).from(events);
  const people = await db.select({ id: users.id, email: users.email }).from(users)
    .where(inArray(users.email, ["katilimci@demo.dinojam.test", "organizator@demo.dinojam.test"]));
  const uploader = people.find((p) => p.email.startsWith("katilimci"))?.id ?? null;
  const org = people.find((p) => p.email.startsWith("organizator"))?.id ?? null;
  let added = 0;
  for (const [i, s] of SCENES.entries()) {
    const ev = evs.find((e) => e.slug === s.slug);
    if (!ev) continue;
    const bytes = pixelScene({ ...s, seed: i + 1 });
    const key = `media/${randomToken()}`;
    await store.put(key, bytes);
    const at = new Date(Date.now() - (SCENES.length - i) * 3600_000);
    const [m] = await db.insert(mediaItems).values({
      // Onaylı kareleri organizatör paylaşmış sayılır; bekleyen kare katılımcının (demo şikâyet ve moderasyon için).
      eventId: ev.id, userId: s.status === "approved" ? org : uploader, kind: "photo", storageKey: key, contentType: "image/png", sizeBytes: bytes.byteLength,
      caption: s.caption, album: s.album, status: s.status, createdAt: at,
      moderatedBy: s.status === "approved" ? org : null, moderatedAt: s.status === "approved" ? at : null,
    }).returning({ id: mediaItems.id });
    await db.insert(mediaTags).values(s.tags.map((tag) => ({ mediaId: m!.id, tag })));
    if (org && s.status === "approved" && i % 2 === 0) await db.insert(mediaLikes).values({ mediaId: m!.id, userId: org });
    added++;
  }
  return added > 0;
}
