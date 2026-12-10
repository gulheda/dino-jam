import { inflateSync } from "node:zlib";
import { ValidationError } from "../errors";

export const MAX_PDF_BYTES = 10 * 1024 * 1024;
/** Sıkıştırılmış akışlar açılırken toplam üst sınır (sıkıştırma bombasına karşı). */
const MAX_INFLATED_BYTES = 40 * 1024 * 1024;

/** PDF içinde etkin içerik anlamına gelen isimler. */
const ACTIVE = /\/(JavaScript|JS|Launch|EmbeddedFile|EmbeddedFiles|RichMedia|XFA|AA|SubmitForm|ImportData|GoToR|GoToE)(?![A-Za-z0-9])/;

type PdfOpts = { field?: string; label?: string; maxBytes?: number };

/** `/J#61vaScript` gibi kaçışları çözer. */
const decodeNames = (s: string) => s.replace(/#([0-9a-fA-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));

/**
 * Transkript doğrulaması (FR-03.5, AT-19). İstemcinin bildirdiği MIME türüne güvenilmez:
 * uzantı + boyut + imza (magic byte) + yapı + etkin içerik taraması.
 */
export function validatePdf(name: string, bytes: Uint8Array, { field = "transcript", label = "Transkript", maxBytes = MAX_PDF_BYTES }: PdfOpts = {}) {
  const fail = (msg: string): never => {
    throw new ValidationError(msg, { [field]: [msg] });
  };
  if (!/\.pdf$/i.test(name)) fail(`${label} PDF dosyası olmalı.`);
  if (bytes.length === 0) fail(`${label} dosyası boş.`);
  if (bytes.length > maxBytes) fail(`${label} en fazla ${Math.round(maxBytes / 1024 / 1024)} MB olabilir.`);

  const text = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("latin1");
  if (!/^%PDF-[12]\.\d/.test(text.slice(0, 16))) fail("Dosya geçerli bir PDF değil.");
  if (!text.slice(-1024).includes("%%EOF")) fail("PDF dosyası eksik ya da bozuk.");
  if (ACTIVE.test(decodeNames(text))) fail("PDF etkin içerik (betik, ek dosya veya bağlantı eylemi) içeriyor. Lütfen düz bir PDF yükle.");

  // Sıkıştırılmış akışların içini de tara (nesne akışlarında gizlenen eylemler).
  let budget = MAX_INFLATED_BYTES;
  const re = /stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const start = m.index + m[0].length;
    const end = text.indexOf("endstream", start);
    if (end < 0) break;
    re.lastIndex = end;
    let out: Buffer;
    try {
      out = inflateSync(Buffer.from(bytes.subarray(start, end)), { maxOutputLength: budget });
    } catch (err) {
      if ((err as { code?: string }).code === "ERR_BUFFER_TOO_LARGE") fail("PDF içeriği çok büyük.");
      continue; // sıkıştırılmamış ya da başka filtre: ham metin zaten tarandı
    }
    budget -= out.length;
    if (ACTIVE.test(decodeNames(out.toString("latin1")))) fail("PDF etkin içerik (betik, ek dosya veya bağlantı eylemi) içeriyor. Lütfen düz bir PDF yükle.");
  }
}
