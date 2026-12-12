import { deflateSync } from "node:zlib";
import { strToU8, zipSync } from "fflate";
import tokens from "@/../tokens.json";
import type { Cell, Table } from "../services/reports";
import { csvCell } from "../services/review";
import { DIFFERENCES, pdfString, textWidth } from "./certificate-pdf";

/**
 * Rapor dışa aktarma (FR-19.1): aynı tablolardan CSV, Excel (.xlsx) ve PDF. Bağımlılık eklenmez:
 * xlsx fflate ile en küçük OOXML paketi, PDF elle yazılır. Formül ya da etkin içerik üretilmez.
 */

// ── CSV ─────────────────────────────────────────────────────
/** Excel uyumlu: UTF-8 BOM, ";" ayraç, CRLF; her tablo başlığıyla, aralarında boş satır. */
export function toCsv(tables: Table[]) {
  const out: string[] = [];
  tables.forEach((t, i) => {
    if (i > 0) out.push("");
    out.push(csvCell(t.title));
    out.push(t.header.map(csvCell).join(";"));
    for (const r of t.rows) out.push(r.map((c) => csvCell(c)).join(";"));
  });
  return "﻿" + out.join("\r\n") + "\r\n";
}

// ── XLSX ────────────────────────────────────────────────────
const xml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!)
  // XML 1.0'da yasak kontrol karakterleri
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
const colName = (i: number) => { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
/** Sayfa adı: en fazla 31 karakter, []:*?/\ yok, benzersiz. */
const sheetNames = (tables: Table[]) => {
  const used = new Set<string>();
  return tables.map((t, i) => {
    let base = t.title.replace(/[[\]:*?/\\]/g, " ").slice(0, 28).trim() || `Sayfa ${i + 1}`;
    while (used.has(base)) base = `${base.slice(0, 26)} ${i + 1}`;
    used.add(base);
    return base;
  });
};

function cellXml(ref: string, v: Cell, style = 0) {
  if (v === null || v === "") return `<c r="${ref}"${style ? ` s="${style}"` : ""}/>`;
  if (typeof v === "number" && Number.isFinite(v)) return `<c r="${ref}"${style ? ` s="${style}"` : ""}><v>${v}</v></c>`;
  return `<c r="${ref}" t="inlineStr"${style ? ` s="${style}"` : ""}><is><t xml:space="preserve">${xml(String(v))}</t></is></c>`;
}

function sheetXml(t: Table) {
  const rows = [t.header, ...t.rows];
  const widths = t.header.map((_, c) => Math.min(60, Math.max(10, ...rows.map((r) => String(r[c] ?? "").length + 2))));
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => cellXml(`${colName(ci)}${ri + 1}`, v, ri === 0 ? 1 : 0)).join("")}</row>`).join("")}</sheetData></worksheet>`;
}

export function toXlsx(tables: Table[]): Uint8Array {
  const names = sheetNames(tables);
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    "xl/styles.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0"/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`),
  };
  tables.forEach((t, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(t)); });
  return zipSync(files, { level: 6, mtime: new Date("2026-01-01T00:00:00Z") });
}

// ── PDF ─────────────────────────────────────────────────────
const M = 48;
type Rgb = [number, number, number];
const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;
const COL = { ink: hex(tokens.color.bg.night.$value), muted: hex(tokens.color["concrete-dark"].$value), accent: hex(tokens.color.accent["cyan-strong"].$value), rule: hex(tokens.color.concrete.$value) };
const rgb = (c: Rgb) => c.map((v) => v.toFixed(3)).join(" ");
/** Sayılar Türkçe biçimde; yıl gibi küçük tam sayılar gruplanmaz (2027, "2.027" değil), kesirliler 2 basamak. */
const fmtCell = (v: Cell) => (v === null ? "—" : typeof v === "number"
  ? v.toLocaleString("tr-TR", { useGrouping: Math.abs(v) >= 10000, minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })
  : v);

/** Sütun genişlikleri içeriğe göre paylaştırılır; çok dar sütun olmaz. */
function columnWidths(t: Table, avail: number) {
  const natural = t.header.map((h, i) => Math.max(Math.min(56, textWidth(h, 8.5, true)), ...t.rows.map((r) => textWidth(fmtCell(r[i] ?? null), 9.5))) + 12);
  const floor = Math.min(48, avail / t.header.length);
  const sum = natural.reduce((a, b) => a + b, 0);
  if (sum <= avail) return natural.map((w) => w + (avail - sum) / natural.length);
  // Sığmıyorsa: önce herkes en az "floor", kalan pay doğal genişliğe oranla
  const extra = avail - floor * natural.length;
  const over = natural.map((w) => Math.max(0, w - floor));
  const overSum = over.reduce((a, b) => a + b, 0) || 1;
  return over.map((o) => floor + (extra * o) / overSum);
}

/** Sığmayan metni "…" ile kısaltır. */
function clip(s: string, size: number, max: number, bold = false) {
  if (textWidth(s, size, bold) <= max) return s;
  let out = s;
  while (out.length > 1 && textWidth(out + "...", size, bold) > max) out = out.slice(0, -1);
  return out + "...";
}

export function toPdf(title: string, subtitle: string, tables: Table[], generatedAt: Date): Uint8Array {
  // Beşten çok sütunlu tablo varsa A4 yatay, yoksa A4 dikey
  const wide = tables.some((t) => t.header.length > 5);
  const PW = wide ? 842 : 595; const PH = wide ? 595 : 842;
  const pages: string[][] = [];
  let ops: string[] = []; let y = 0;
  const text = (s: string, x: number, yy: number, size: number, opts: { bold?: boolean; color?: Rgb; right?: boolean } = {}) => {
    const w = textWidth(s, size, opts.bold);
    ops.push(`BT ${rgb(opts.color ?? COL.ink)} rg /${opts.bold ? "F2" : "F1"} ${size} Tf ${(opts.right ? x - w : x).toFixed(2)} ${yy.toFixed(2)} Td ${pdfString(s)} Tj ET`);
  };
  const rule = (yy: number, color: Rgb, h = 0.6) => ops.push(`${rgb(color)} rg ${M} ${yy.toFixed(2)} ${PW - 2 * M} ${h} re f`);
  const newPage = () => {
    ops = []; pages.push(ops); y = PH - M;
    text("DINO JAM · Kontrol odası", M, y, 9, { bold: true, color: COL.accent });
    text(`Sayfa ${pages.length}`, PW - M, y, 9, { color: COL.muted, right: true });
    y -= 26;
  };
  newPage();
  text(title, M, y, 20, { bold: true }); y -= 18;
  text(subtitle, M, y, 10, { color: COL.muted }); y -= 26;

  for (const t of tables) {
    const widths = columnWidths(t, PW - 2 * M);
    const xs = widths.map((_, i) => M + widths.slice(0, i).reduce((a, b) => a + b, 0));
    const numeric = t.header.map((_, i) => t.rows.length > 0 && t.rows.every((r) => r[i] === null || typeof r[i] === "number"));
    const rowH = 16;
    if (y < M + rowH * 4) newPage();
    text(t.title, M, y, 13, { bold: true, color: COL.accent }); y -= 8;
    rule(y, COL.accent, 1.2); y -= 14;
    const head = () => {
      t.header.forEach((h, i) => text(clip(h, 8.5, widths[i]! - 8, true), numeric[i] ? xs[i]! + widths[i]! - 6 : xs[i]!, y, 8.5, { bold: true, color: COL.muted, right: numeric[i] }));
      y -= 6; rule(y, COL.rule); y -= 12;
    };
    head();
    for (const r of t.rows) {
      if (y < M + rowH) { newPage(); head(); }
      r.forEach((v, i) => {
        const s = clip(fmtCell(v), 9.5, widths[i]! - 8);
        const right = numeric[i] || typeof v === "number";
        text(s, right ? xs[i]! + widths[i]! - 6 : xs[i]!, y, 9.5, { right });
      });
      y -= rowH;
    }
    y -= 14;
  }
  const footer = `Oluşturma: ${generatedAt.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" })} · Kişisel veri içermez.`;
  pages.forEach((p) => { ops = p; text(footer, M, M - 20, 8, { color: COL.muted }); });
  return assemble(pages.map((p) => p.join("\n")), title, generatedAt, PW, PH);
}

function assemble(contents: string[], title: string, at: Date, PW: number, PH: number) {
  const objs: Buffer[] = [];
  const n = contents.length;
  // 1 Catalog, 2 Pages, 3 F1, 4 F2, 5 Encoding, sonra her sayfa için (Page, Contents), en sonda Info
  const pageId = (i: number) => 6 + i * 2;
  const add = (s: string | Buffer[]) => objs.push(typeof s === "string" ? Buffer.from(s, "latin1") : Buffer.concat(s));
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(`<< /Type /Pages /Kids [${contents.map((_, i) => `${pageId(i)} 0 R`).join(" ")}] /Count ${n} >>`);
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding 5 0 R >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding 5 0 R >>");
  add(`<< /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences ${DIFFERENCES} >>`);
  contents.forEach((c, i) => {
    const stream = deflateSync(Buffer.from(c, "latin1"));
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageId(i) + 1} 0 R >>`);
    add([Buffer.from(`<< /Length ${stream.length} /Filter /FlateDecode >>\nstream\n`, "latin1"), stream, Buffer.from("\nendstream", "latin1")]);
  });
  add(`<< /Title ${pdfString(title)} /Producer (DINO JAM) /CreationDate (D:${at.toISOString().replace(/[-:T]/g, "").slice(0, 14)}Z) >>`);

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
