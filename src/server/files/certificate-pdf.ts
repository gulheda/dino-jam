import { deflateSync } from "node:zlib";
import QRCode from "qrcode";
import tokens from "@/../tokens.json";
import { DINO_BODY, DINO_LEGS } from "@/components/ui/Dino";
import { certificateSentence, type CertificateKind } from "@/lib/certificates";

/**
 * Sertifika PDF'i (FR-16.1). Bağımlılık eklemeden elle yazılır: A4 yatay, tek sayfa, standart Helvetica.
 * Etkin içerik (betik, bağlantı eylemi, ek dosya) yoktur; renkler tokens.json'dan gelir.
 */
export type CertificatePdfInput = {
  kind: CertificateKind; code: string; holderName: string; eventName: string; title: string; detail: string; body?: string | null;
  signerName: string; signerTitle: string; issuedAt: Date; verifyUrl: string;
};

const W = 842;
const H = 595;

type Rgb = [number, number, number];
const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;
const C = tokens.color;
const COL = {
  paper: hex(C.paper.$value), night: hex(C.bg.night.$value), ink: hex(C.mascot.ink.$value), white: hex(C.mascot.white.$value),
  shade: hex(C.mascot.shade.$value), cyan: hex(C.accent.cyan.$value), cyanStrong: hex(C.accent["cyan-strong"].$value),
  neon: hex(C.accent.neon.$value), muted: hex(C["concrete-dark"].$value), trophy: hex(C.trophy.$value),
};

// ── Metin kodlaması: WinAnsi + Türkçe harfler için /Differences ─────────
const TR: Record<string, number> = { "Ğ": 0x80, "ğ": 0x81, "İ": 0x82, "ı": 0x83, "Ş": 0x84, "ş": 0x85 };
export const DIFFERENCES = "[128 /Gbreve /gbreve /Idotaccent /dotlessi /Scedilla /scedilla]";
const WINANSI_EXTRA: Record<string, number> = { "–": 0x96, "—": 0x97, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95 };

function encode(s: string): number[] {
  const out: number[] = [];
  for (const ch of s.normalize("NFC")) {
    const tr = TR[ch];
    if (tr !== undefined) { out.push(tr); continue; }
    const extra = WINANSI_EXTRA[ch];
    if (extra !== undefined) { out.push(extra); continue; }
    if (ch === "…") { out.push(0x2e, 0x2e, 0x2e); continue; }
    const cp = ch.codePointAt(0)!;
    out.push((cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff) ? cp : 0x3f);
  }
  return out;
}

/** PDF dize sabiti; ASCII dışı baytlar sekizlik kaçışla. */
export function pdfString(s: string) {
  return `(${encode(s).map((b) => (b === 0x28 || b === 0x29 || b === 0x5c ? `\\${String.fromCharCode(b)}` : b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : `\\${b.toString(8).padStart(3, "0")}`)).join("")})`;
}

// Helvetica ve Helvetica-Bold genişlikleri (1/1000 em), 32–126; Türkçe harfler ayrıca.
const HELV = "278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584".split(",").map(Number);
const HELV_B = "278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584".split(",").map(Number);
const TR_W: Record<string, [number, number]> = {
  "Ç": [722, 722], "ç": [500, 556], "Ö": [778, 778], "ö": [556, 611], "Ü": [722, 722], "ü": [556, 611],
  "Ğ": [778, 778], "ğ": [556, 611], "İ": [278, 278], "ı": [278, 278], "Ş": [667, 667], "ş": [500, 556], "·": [278, 278],
};

export function textWidth(s: string, size: number, bold = false) {
  let w = 0;
  for (const ch of s.normalize("NFC")) {
    const cp = ch.codePointAt(0)!;
    const t = TR_W[ch];
    w += t ? t[bold ? 1 : 0] : cp >= 32 && cp <= 126 ? (bold ? HELV_B : HELV)[cp - 32]! : 556;
  }
  return (w * size) / 1000;
}

/** Sığmazsa yazı boyutunu küçültür. */
const fit = (s: string, size: number, max: number, bold = false) => Math.min(size, size * (max / Math.max(1, textWidth(s, size, bold))));

/** Kelime kaydırma. */
function wrap(s: string, size: number, max: number, bold = false) {
  const lines: string[] = [];
  let cur = "";
  for (const word of s.split(/\s+/)) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && textWidth(next, size, bold) > max) { lines.push(cur); cur = word; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

class Canvas {
  ops: string[] = [];
  private n = (v: number) => (Math.round(v * 100) / 100).toString();
  fill(c: Rgb) { this.ops.push(`${c.map(this.n).join(" ")} rg`); return this; }
  rect(x: number, y: number, w: number, h: number) { this.ops.push(`${this.n(x)} ${this.n(y)} ${this.n(w)} ${this.n(h)} re f`); return this; }
  text(s: string, x: number, y: number, size: number, { bold = false, align = "left" as "left" | "center" | "right", color = COL.ink } = {}) {
    const w = textWidth(s, size, bold);
    const tx = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
    this.fill(color);
    this.ops.push(`BT /${bold ? "F2" : "F1"} ${this.n(size)} Tf ${this.n(tx)} ${this.n(y)} Td ${pdfString(s)} Tj ET`);
    return this;
  }
}

/** Piksel çerçeve: kalın lacivert kenar, basamaklı köşe blokları, iç turkuaz çizgi. */
function frame(c: Canvas) {
  const m = 22; const t = 10; const p = 10;
  c.fill(COL.paper).rect(0, 0, W, H);
  c.fill(COL.night).rect(m, m, W - 2 * m, t).rect(m, H - m - t, W - 2 * m, t).rect(m, m, t, H - 2 * m).rect(W - m - t, m, t, H - 2 * m);
  const i = m + t + 8;
  c.fill(COL.cyanStrong).rect(i, i, W - 2 * i, 2).rect(i, H - i - 2, W - 2 * i, 2).rect(i, i, 2, H - 2 * i).rect(W - i - 2, i, 2, H - 2 * i);
  // Köşelerde basamaklı piksel blok (chamfer hissi) ve neon nokta.
  for (const [cx, cy, sx, sy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]] as const) {
    const cell = (ix: number, iy: number) => c.rect(sx > 0 ? cx + t + ix * p : cx - t - (ix + 1) * p, sy > 0 ? cy + t + iy * p : cy - t - (iy + 1) * p, p, p);
    c.fill(COL.night);
    for (const [ix, iy] of [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]] as const) cell(ix, iy);
    c.fill(COL.neon);
    cell(1, 1);
  }
  // Alt bant: piksel kesik çizgi
  c.fill(COL.cyan);
  for (let x = i + 20; x < W - i - 20; x += 24) c.rect(x, i + 6, 12, 3);
}

/** Dino maskotu: Dino.tsx'teki 24×24 ızgaradan, 1 piksel lacivert kontürle. */
function dino(c: Canvas, x: number, y: number, px: number) {
  const rows = [...DINO_BODY, ...DINO_LEGS.stand];
  const cells: [number, number, string][] = [];
  rows.forEach((row, r) => [...row].forEach((ch, col) => { if (ch !== ".") cells.push([col, r, ch]); }));
  c.fill(COL.ink);
  for (const [col, r] of cells) c.rect(x + (col - 1) * px, y - (r + 2) * px, px * 3, px * 3);
  for (const [col, r, ch] of cells) {
    c.fill(ch === "k" ? COL.ink : ch === "s" ? COL.shade : ch === "h" ? COL.cyan : COL.white).rect(x + col * px, y - (r + 1) * px, px, px);
  }
}

function qr(c: Canvas, text: string, x: number, y: number, size: number) {
  const q = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = q.modules.size;
  const quiet = 2;
  const m = size / (n + quiet * 2);
  c.fill(COL.white).rect(x, y, size, size);
  c.fill(COL.ink);
  for (let r = 0; r < n; r++) {
    let start = -1;
    for (let col = 0; col <= n; col++) {
      const on = col < n && q.modules.data[r * n + col] === 1;
      if (on && start < 0) start = col;
      if (!on && start >= 0) { c.rect(x + (quiet + start) * m, y + size - (quiet + r + 1) * m, (col - start) * m, m); start = -1; }
    }
  }
}

const dateTr = (d: Date) => d.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Istanbul" });

export function buildCertificatePdf(d: CertificatePdfInput): Uint8Array {
  const c = new Canvas();
  frame(c);
  const cx = W / 2;
  const inner = W - 2 * 90;
  c.text("DINO JAM", 70, H - 78, 12, { bold: true, color: COL.cyanStrong });
  c.text(d.eventName, W - 70, H - 78, 11, { align: "right", color: COL.muted });
  const title = d.title.toLocaleUpperCase("tr");
  c.text(title, cx, H - 150, fit(title, 34, inner, true), { bold: true, align: "center", color: COL.night });
  c.fill(COL.neon).rect(cx - 60, H - 166, 120, 4);
  c.text("Bu belge,", cx, H - 205, 14, { align: "center", color: COL.muted });
  c.text(d.holderName, cx, H - 250, fit(d.holderName, 36, inner, true), { bold: true, align: "center", color: COL.ink });
  let y = H - 290;
  for (const line of wrap(d.body || certificateSentence(d.kind, d.eventName, d.detail), 14, inner - 80)) { c.text(line, cx, y, 14, { align: "center" }); y -= 20; }
  if (d.detail && d.kind === "award") {
    c.text(d.detail, cx, y - 6, fit(d.detail, 18, inner, true), { bold: true, align: "center", color: COL.cyanStrong });
  }

  // İmza bloğu
  const sx = 90;
  c.text(dateTr(d.issuedAt), sx, 150, 11, { color: COL.muted });
  c.fill(COL.night).rect(sx, 128, 210, 1.5);
  c.text(d.signerName, sx, 110, fit(d.signerName, 13, 260, true), { bold: true });
  c.text(d.signerTitle, sx, 94, fit(d.signerTitle, 11, 260), { color: COL.muted });

  // Dino (sertifikayı tutar gibi ortada altta)
  dino(c, cx - 40, 150, 3.2);
  c.fill(COL.trophy).rect(cx + 34, 104, 22, 16);
  c.fill(COL.night).rect(cx + 34, 104, 22, 2).rect(cx + 34, 118, 22, 2);

  // QR ve belge no
  const qs = 96;
  const qx = W - 90 - qs;
  qr(c, d.verifyUrl, qx, 104, qs);
  c.text(`Belge no: ${d.code}`, qx + qs, 88, 10, { bold: true, align: "right" });
  const url = d.verifyUrl.replace(/^https?:\/\//, "");
  c.text(url, qx + qs, 76, fit(url, 8, 300), { align: "right", color: COL.muted });

  return assemble(c.ops.join("\n"), d);
}

function assemble(content: string, d: CertificatePdfInput) {
  const stream = deflateSync(Buffer.from(content, "latin1"));
  const objs: Buffer[] = [];
  const add = (s: string | Buffer[]) => objs.push(typeof s === "string" ? Buffer.from(s, "latin1") : Buffer.concat(s));
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>`);
  add([Buffer.from(`<< /Length ${stream.length} /Filter /FlateDecode >>\nstream\n`, "latin1"), stream, Buffer.from("\nendstream", "latin1")]);
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding 7 0 R >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding 7 0 R >>");
  add(`<< /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences ${DIFFERENCES} >>`);
  add(`<< /Title ${pdfString(`${d.title} · ${d.code}`)} /Producer (DINO JAM) /CreationDate (D:${d.issuedAt.toISOString().replace(/[-:T]/g, "").slice(0, 14)}Z) >>`);

  const parts: Buffer[] = [Buffer.from("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n", "latin1")];
  let offset = parts[0]!.length;
  const xref: number[] = [];
  objs.forEach((body, i) => {
    xref.push(offset);
    const chunk = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`, "latin1"), body, Buffer.from("\nendobj\n", "latin1")]);
    parts.push(chunk);
    offset += chunk.length;
  });
  const table = [`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`, ...xref.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`)].join("");
  parts.push(Buffer.from(`${table}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${objs.length} 0 R >>\nstartxref\n${offset}\n%%EOF\n`, "latin1"));
  return new Uint8Array(Buffer.concat(parts));
}
