/**
 * Medya duvarı dosyaları (FR-15.1). Tür, istemcinin söylediğine bakılmadan içerik imzasından bulunur;
 * fotoğraf ve videolardaki meta veri (konum, cihaz, yazar, tarih) yayımlanmadan önce silinir.
 */
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const MEDIA_ACCEPT = "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,.jpg,.jpeg,.png,.webp,.gif,.mp4,.mov";

export type MediaKind = "photo" | "video";
export type PreparedMedia = { kind: MediaKind; contentType: string; bytes: Uint8Array };

class Malformed extends Error {}
const ascii = (b: Uint8Array, at: number, len: number) => String.fromCharCode(...b.subarray(at, at + len));
const be32 = (b: Uint8Array, at: number) => ((b[at]! << 24) >>> 0) + (b[at + 1]! << 16) + (b[at + 2]! << 8) + b[at + 3]!;
const le32 = (b: Uint8Array, at: number) => b[at]! + (b[at + 1]! << 8) + (b[at + 2]! << 16) + ((b[at + 3]! << 24) >>> 0);
function need(b: Uint8Array, end: number) { if (end > b.byteLength) throw new Malformed(); }

function concat(parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.byteLength; }
  return out;
}

function sniff(b: Uint8Array): { kind: MediaKind; contentType: string } | { error: string } | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { kind: "photo", contentType: "image/jpeg" };
  if (b.byteLength >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((x, i) => b[i] === x)) return { kind: "photo", contentType: "image/png" };
  if (b.byteLength >= 6 && (ascii(b, 0, 6) === "GIF87a" || ascii(b, 0, 6) === "GIF89a")) return { kind: "photo", contentType: "image/gif" };
  if (b.byteLength >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return { kind: "photo", contentType: "image/webp" };
  if (b.byteLength >= 12 && ascii(b, 4, 4) === "ftyp") {
    const brand = ascii(b, 8, 4);
    if (/^(heic|heix|hevc|mif1|msf1|avif)$/.test(brand)) return { error: "HEIC/AVIF fotoğraflar desteklenmiyor; JPG ya da PNG olarak kaydedip yükle." };
    return { kind: "video", contentType: brand === "qt  " ? "video/quicktime" : "video/mp4" };
  }
  return null;
}

// ── JPEG ──────────────────────────────────────────────────
/** EXIF'ten yalnızca yön bilgisini okur; telefon fotoğrafları yan dönmesin diye korunur. */
function exifOrientation(seg: Uint8Array): number | null {
  if (seg.byteLength < 14 || ascii(seg, 0, 6) !== "Exif\0\0") return null;
  const t = seg.subarray(6);
  const little = ascii(t, 0, 2) === "II";
  const u16 = (at: number) => (little ? t[at]! + (t[at + 1]! << 8) : (t[at]! << 8) + t[at + 1]!);
  const u32 = (at: number) => (little ? le32(t, at) : be32(t, at));
  const ifd = u32(4);
  if (ifd + 2 > t.byteLength) return null;
  const n = u16(ifd);
  for (let i = 0; i < n; i++) {
    const e = ifd + 2 + i * 12;
    if (e + 12 > t.byteLength) return null;
    if (u16(e) === 0x0112) { const v = u16(e + 8); return v >= 1 && v <= 8 ? v : null; }
  }
  return null;
}

function orientationApp1(v: number) {
  // "Exif\0\0" + TIFF (MM) + IFD0 { Orientation SHORT = v } + sonraki IFD yok
  const body = [0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, v, 0, 0, 0, 0, 0, 0];
  const len = body.length + 2;
  return new Uint8Array([0xff, 0xe1, len >> 8, len & 0xff, ...body]);
}

/** APP0 (JFIF), APP2 (renk profili) ve APP14 (Adobe) kalır; diğer APP ve yorum parçaları atılır. */
export function stripJpeg(b: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  let orientation: number | null = null;
  let i = 2;
  for (;;) {
    need(b, i + 2);
    if (b[i] !== 0xff) throw new Malformed();
    const m = b[i + 1]!;
    if (m === 0xff) { i++; continue; }
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { parts.push(b.subarray(i, i + 2)); i += 2; continue; }
    if (m === 0xd9) { parts.push(b.subarray(i, i + 2)); break; }
    need(b, i + 4);
    const len = (b[i + 2]! << 8) + b[i + 3]!;
    if (len < 2) throw new Malformed();
    need(b, i + 2 + len);
    if (m === 0xda) { parts.push(b.subarray(i)); break; } // tarama verisi: dosyanın sonuna kadar olduğu gibi
    const isApp = m >= 0xe0 && m <= 0xef;
    if (m === 0xe1 && orientation === null) orientation = exifOrientation(b.subarray(i + 4, i + 2 + len));
    if ((isApp && m !== 0xe0 && m !== 0xe2 && m !== 0xee) || m === 0xfe) { i += 2 + len; continue; }
    parts.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  if (orientation && orientation !== 1) parts.splice(1, 0, orientationApp1(orientation));
  return concat(parts);
}

// ── PNG ───────────────────────────────────────────────────
const PNG_DROP = new Set(["tEXt", "iTXt", "zTXt", "eXIf", "tIME"]);
export function stripPng(b: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  let i = 8;
  let first = true;
  for (;;) {
    need(b, i + 12);
    const len = be32(b, i);
    const type = ascii(b, i + 4, 4);
    need(b, i + 12 + len);
    if (first && type !== "IHDR") throw new Malformed();
    first = false;
    if (!PNG_DROP.has(type)) parts.push(b.subarray(i, i + 12 + len));
    i += 12 + len;
    if (type === "IEND") break;
  }
  return concat(parts);
}

// ── WebP ──────────────────────────────────────────────────
export function stripWebp(b: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [];
  const end = Math.min(b.byteLength, 8 + le32(b, 4));
  let i = 12;
  while (i + 8 <= end) {
    const type = ascii(b, i, 4);
    const len = le32(b, i + 4);
    const full = 8 + len + (len & 1);
    need(b, i + 8 + len);
    if (type === "EXIF" || type === "XMP ") { i += full; continue; }
    const chunk = b.slice(i, Math.min(i + full, end));
    if (type === "VP8X" && chunk.byteLength > 8) chunk[8] = chunk[8]! & ~0x0c; // EXIF ve XMP bayrakları
    parts.push(chunk);
    i += full;
  }
  if (parts.length === 0) throw new Malformed();
  const body = concat(parts);
  const head = new Uint8Array(12);
  head.set(b.subarray(0, 12));
  const size = body.byteLength + 4;
  head[4] = size & 0xff; head[5] = (size >> 8) & 0xff; head[6] = (size >> 16) & 0xff; head[7] = (size >>> 24) & 0xff;
  return concat([head, body]);
}

// ── GIF ───────────────────────────────────────────────────
function subBlocksEnd(b: Uint8Array, i: number) {
  for (;;) { need(b, i + 1); const n = b[i]!; i += 1 + n; if (n === 0) return i; }
}
/** Yorum ve uygulama uzantıları (XMP dahil) atılır; döngü bilgisi (NETSCAPE2.0) kalır. */
export function stripGif(b: Uint8Array): Uint8Array {
  need(b, 13);
  const parts: Uint8Array[] = [];
  let i = 13;
  if (b[10]! & 0x80) i += 3 * (1 << ((b[10]! & 7) + 1));
  need(b, i);
  parts.push(b.subarray(0, i));
  for (;;) {
    need(b, i + 1);
    const t = b[i]!;
    if (t === 0x3b) { parts.push(b.subarray(i, i + 1)); break; }
    if (t === 0x21) {
      need(b, i + 2);
      const label = b[i + 1]!;
      const end = subBlocksEnd(b, i + 2);
      const keep = label === 0xf9 || label === 0x01 || (label === 0xff && b[i + 2] === 11 && ascii(b, i + 3, 11) === "NETSCAPE2.0");
      if (keep) parts.push(b.subarray(i, end));
      i = end;
      continue;
    }
    if (t === 0x2c) {
      need(b, i + 10);
      let j = i + 10;
      if (b[i + 9]! & 0x80) j += 3 * (1 << ((b[i + 9]! & 7) + 1));
      const end = subBlocksEnd(b, j + 1);
      parts.push(b.subarray(i, end));
      i = end;
      continue;
    }
    throw new Malformed();
  }
  return concat(parts);
}

// ── MP4 / MOV ─────────────────────────────────────────────
const MP4_HIDE = new Set(["udta", "meta", "uuid", "XMP_"]);
const MP4_CONTAINERS = new Set(["moov", "trak"]);
/** Kutular silinmez, adı "free" yapılır: boyut ve ofsetler (stco) değişmez, oynatma bozulmaz. */
export function stripMp4(src: Uint8Array): Uint8Array {
  const b = src.slice();
  const walk = (start: number, end: number, top: boolean) => {
    let i = start;
    while (i + 8 <= end) {
      let size = be32(b, i);
      let header = 8;
      if (size === 1) { need(b, i + 16); size = be32(b, i + 8) * 2 ** 32 + be32(b, i + 12); header = 16; }
      else if (size === 0) size = end - i;
      if (size < header || i + size > end) throw new Malformed();
      const type = ascii(b, i + 4, 4);
      if (top && i === 0 && type !== "ftyp") throw new Malformed();
      if (MP4_HIDE.has(type)) b.set([0x66, 0x72, 0x65, 0x65], i + 4);
      else if (MP4_CONTAINERS.has(type)) walk(i + header, i + size, false);
      i += size;
    }
  };
  walk(0, b.byteLength, true);
  return b;
}

/** Dosyayı tanır, sınırları uygular ve meta veriyi temizler. */
export function prepareMedia(bytes: Uint8Array): PreparedMedia | { error: string } {
  if (bytes.byteLength === 0) return { error: "Dosya boş." };
  const t = sniff(bytes);
  if (!t) return { error: "JPG, PNG, WebP, GIF fotoğraf ya da MP4/MOV video yükleyebilirsin." };
  if ("error" in t) return t;
  if (t.kind === "photo" && bytes.byteLength > PHOTO_MAX_BYTES) return { error: "Fotoğraf en fazla 10 MB olabilir." };
  if (t.kind === "video" && bytes.byteLength > VIDEO_MAX_BYTES) return { error: "Video en fazla 50 MB olabilir." };
  try {
    const clean = t.contentType === "image/jpeg" ? stripJpeg(bytes)
      : t.contentType === "image/png" ? stripPng(bytes)
      : t.contentType === "image/webp" ? stripWebp(bytes)
      : t.contentType === "image/gif" ? stripGif(bytes)
      : stripMp4(bytes);
    return { ...t, bytes: clean };
  } catch (e) {
    if (e instanceof Malformed) return { error: "Dosya bozuk görünüyor; başka bir dosya dene." };
    throw e;
  }
}
