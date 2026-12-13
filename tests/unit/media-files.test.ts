import { describe, expect, it } from "vitest";
import { prepareMedia, PHOTO_MAX_BYTES } from "@/server/files/media";

const enc = (s: string) => [...s].map((c) => c.charCodeAt(0));
const be32 = (n: number) => [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
const le32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
const seg = (m: number, body: number[]) => [0xff, m, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
const text = (b: Uint8Array) => Buffer.from(b).toString("latin1");

/** Yönü 6 olan, GPS ve yazar bilgisi taşıyan sentetik JPEG. */
function jpeg() {
  const tiff = [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0, ...enc("GPS 39.6484N 27.8826E")];
  return new Uint8Array([
    0xff, 0xd8,
    ...seg(0xe0, enc("JFIF\0\x01\x01\0\0\x01\0\x01\0\0")),
    ...seg(0xe1, [...enc("Exif\0\0"), ...tiff]),
    ...seg(0xe1, enc("http://ns.adobe.com/xap/1.0/\0<x:creator>Gizli Kişi</x:creator>")),
    ...seg(0xed, enc("Photoshop 3.0\0IPTC-yazar")),
    ...seg(0xfe, enc("yorum: ev adresi")),
    ...seg(0xdb, [0, ...Array(64).fill(1)]),
    ...seg(0xda, [1, 1, 0, 0, 63, 0]), 0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9,
  ]);
}

function pngChunk(type: string, data: number[]) { return [...be32(data.length), ...enc(type), ...data, 0, 0, 0, 0]; }
function png() {
  return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...pngChunk("IHDR", [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]),
    ...pngChunk("tEXt", enc("Author\0Gizli Kişi")),
    ...pngChunk("eXIf", enc("MM\0*GPS")),
    ...pngChunk("IDAT", [1, 2, 3]),
    ...pngChunk("IEND", [])]);
}

function webp() {
  const chunk = (t: string, d: number[]) => [...enc(t), ...le32(d.length), ...d, ...(d.length & 1 ? [0] : [])];
  const body = [...enc("WEBP"), ...chunk("VP8X", [0x0c, 0, 0, 0, 0, 0, 0, 0, 0, 0]), ...chunk("VP8L", [1, 2, 3, 4, 5]), ...chunk("EXIF", enc("GPS 39.6N")), ...chunk("XMP ", enc("<creator/>"))];
  return new Uint8Array([...enc("RIFF"), ...le32(body.length), ...body]);
}

function gif() {
  return new Uint8Array([...enc("GIF89a"), 1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 255, 255, 255,
    0x21, 0xff, 11, ...enc("NETSCAPE2.0"), 3, 1, 0, 0, 0,
    0x21, 0xfe, 6, ...enc("gizli!"), 0,
    0x21, 0xff, 11, ...enc("XMP DataXMP"), 4, ...enc("<a/>"), 0,
    0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x4c, 0x01, 0, 0x3b]);
}

function box(type: string, payload: number[]) { return [...be32(8 + payload.length), ...enc(type), ...payload]; }
function mp4() {
  return new Uint8Array([
    ...box("ftyp", enc("isom\0\0\0\x01isom")),
    ...box("moov", [...box("mvhd", Array(20).fill(0)), ...box("udta", box("\xa9xyz", enc("+39.6484+027.8826/"))), ...box("trak", [...box("tkhd", Array(8).fill(0)), ...box("meta", enc("Apple iPhone"))])]),
    ...box("mdat", [9, 9, 9, 9]),
  ]);
}

describe("medya dosyaları: tür tanıma ve meta veri temizliği (FR-15.1)", () => {
  it("JPEG: EXIF/XMP/IPTC/yorum gider, yön korunur, görüntü verisi aynı kalır", () => {
    const r = prepareMedia(jpeg());
    if ("error" in r) throw new Error(r.error);
    expect(r).toMatchObject({ kind: "photo", contentType: "image/jpeg" });
    const s = text(r.bytes);
    for (const leak of ["GPS", "Gizli", "IPTC", "ev adresi", "adobe"]) expect(s).not.toContain(leak);
    expect(s).toContain("JFIF");
    // Yalnızca yön etiketi (0x0112 = 6) kalır
    expect(s).toContain("Exif\0\0MM\0*");
    expect([...r.bytes]).toEqual(expect.arrayContaining([0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6]));
    expect(text(r.bytes).endsWith("\x12\x34\xff\x00\x56\xff\xd9")).toBe(true);
  });

  it("PNG, WebP ve GIF: metin ve EXIF parçaları atılır, yapı geçerli kalır", () => {
    const p = prepareMedia(png());
    if ("error" in p) throw new Error(p.error);
    expect(text(p.bytes)).not.toMatch(/Gizli|GPS|tEXt|eXIf/);
    expect(text(p.bytes)).toMatch(/IHDR.*IDAT.*IEND/s);

    const w = prepareMedia(webp());
    if ("error" in w) throw new Error(w.error);
    expect(text(w.bytes)).not.toMatch(/GPS|EXIF|XMP|creator/);
    const riffSize = w.bytes[4]! + (w.bytes[5]! << 8) + (w.bytes[6]! << 16);
    expect(riffSize).toBe(w.bytes.byteLength - 8);
    expect(w.bytes[20]! & 0x0c).toBe(0); // VP8X EXIF/XMP bayrakları

    const g = prepareMedia(gif());
    if ("error" in g) throw new Error(g.error);
    expect(text(g.bytes)).not.toMatch(/gizli|XMP/);
    expect(text(g.bytes)).toContain("NETSCAPE2.0");
    expect(g.bytes.at(-1)).toBe(0x3b);
  });

  it("MP4: udta/meta kutuları aynı boyutta 'free' olur (ofsetler bozulmaz)", () => {
    const src = mp4();
    const r = prepareMedia(src);
    if ("error" in r) throw new Error(r.error);
    expect(r).toMatchObject({ kind: "video", contentType: "video/mp4" });
    expect(r.bytes.byteLength).toBe(src.byteLength);
    expect(text(r.bytes)).not.toMatch(/udta|meta/);
    expect(text(r.bytes)).toContain("mdat");
    expect(text(src)).toContain("udta"); // kaynak değiştirilmedi
  });

  it("imza tutmayan, SVG/HTML, HEIC, bozuk ya da büyük dosya reddedilir", () => {
    const err = (b: Uint8Array) => ("error" in prepareMedia(b) ? (prepareMedia(b) as { error: string }).error : null);
    expect(err(new Uint8Array(enc("<svg onload=alert(1)>")))).toMatch(/JPG, PNG/);
    expect(err(new Uint8Array(enc("<html><script>")))).toMatch(/JPG, PNG/);
    expect(err(new Uint8Array([...be32(24), ...enc("ftypheic"), 0, 0, 0, 0, ...enc("mif1heic")]))).toMatch(/HEIC/);
    expect(err(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x40, 0x00, 1]))).toMatch(/bozuk/);
    expect(err(new Uint8Array(0))).toMatch(/boş/);
    const big = new Uint8Array(PHOTO_MAX_BYTES + 1); big.set([0xff, 0xd8, 0xff]);
    expect(err(big)).toMatch(/10 MB/);
  });
});
