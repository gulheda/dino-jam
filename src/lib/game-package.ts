import { unzipSync } from "fflate";

/** Oyun paketi sınırları (FEAT-10 teknik tasarım §3). */
export const GAME_LIMITS = {
  maxUploadBytes: 50 * 1024 * 1024,
  maxUnpackedBytes: 150 * 1024 * 1024,
  maxFiles: 1000,
} as const;

export type GameAsset = { path: string; bytes: Uint8Array; contentType: string; contentEncoding: string | null };
export type ParsedPackage =
  | { ok: true; kind: "html" | "zip"; entryPath: string; assets: GameAsset[]; totalBytes: number }
  | { ok: false; reason: string };

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8", htm: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8", json: "application/json", wasm: "application/wasm",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", ico: "image/x-icon",
  mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", m4a: "audio/mp4", mp4: "video/mp4", webm: "video/webm",
  ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2",
  txt: "text/plain; charset=utf-8", xml: "application/xml", data: "application/octet-stream", unityweb: "application/octet-stream",
};

/** Uzantıdan içerik türü; `.gz`/`.br` sıkıştırılmış Unity çıktıları alttaki türle sunulur. */
export function contentTypeOf(path: string): { contentType: string; contentEncoding: string | null } {
  const lower = path.toLowerCase();
  let encoding: string | null = null;
  let base = lower;
  if (lower.endsWith(".gz")) { encoding = "gzip"; base = lower.slice(0, -3); }
  else if (lower.endsWith(".br")) { encoding = "br"; base = lower.slice(0, -3); }
  const ext = base.includes(".") ? base.slice(base.lastIndexOf(".") + 1) : "";
  return { contentType: TYPES[ext] ?? "application/octet-stream", contentEncoding: encoding };
}

/** Güvenli göreli yol mu? `..`, mutlak yol, ters bölü ve kontrol karakterleri reddedilir. */
export function safeAssetPath(p: string): boolean {
  if (!p || p.length > 300) return false;
  if (p.startsWith("/") || p.includes("\\") || /[\u0000-\u001f]/.test(p)) return false;
  return p.split("/").every((seg) => seg !== "" && seg !== "." && seg !== "..");
}

const ignored = (p: string) => p.startsWith("__MACOSX/") || p.split("/").pop() === ".DS_Store";

/** Tek HTML dosyası veya zip paketini doğrular ve dosya listesine çevirir. */
export function parseGamePackage(name: string, bytes: Uint8Array): ParsedPackage {
  if (bytes.byteLength === 0) return { ok: false, reason: "Dosya boş." };
  if (bytes.byteLength > GAME_LIMITS.maxUploadBytes) return { ok: false, reason: "Paket en fazla 50 MB olabilir." };
  const lower = name.toLowerCase();

  if (lower.endsWith(".html") || lower.endsWith(".htm")) {
    return { ok: true, kind: "html", entryPath: "index.html", totalBytes: bytes.byteLength,
      assets: [{ path: "index.html", bytes, ...contentTypeOf("index.html") }] };
  }
  if (!lower.endsWith(".zip")) return { ok: false, reason: "Yalnızca .html veya .zip yükleyebilirsin." };
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return { ok: false, reason: "Zip dosyası okunamadı." };

  let unpacked = 0;
  let count = 0;
  let bad: string | null = null;
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, {
      filter: (f) => {
        if (f.name.endsWith("/") || ignored(f.name)) return false;
        if (!safeAssetPath(f.name)) { bad ??= `Güvensiz dosya yolu: ${f.name.slice(0, 80)}`; return false; }
        count += 1;
        unpacked += f.originalSize;
        if (count > GAME_LIMITS.maxFiles) { bad ??= "Pakette en fazla 1000 dosya olabilir."; return false; }
        if (unpacked > GAME_LIMITS.maxUnpackedBytes) { bad ??= "Açılmış paket en fazla 150 MB olabilir."; return false; }
        return true;
      },
    });
  } catch {
    return { ok: false, reason: "Zip dosyası okunamadı." };
  }
  if (bad) return { ok: false, reason: bad };

  let paths = Object.keys(entries);
  if (paths.length === 0) return { ok: false, reason: "Zip boş." };
  // Tek üst klasör (ör. "build/") varsa soyulur.
  const tops = new Set(paths.map((p) => p.split("/")[0]));
  let prefix = "";
  if (tops.size === 1 && paths.every((p) => p.includes("/")) && !entries["index.html"]) prefix = `${[...tops][0]}/`;
  paths = paths.map((p) => p.slice(prefix.length));
  if (!paths.includes("index.html")) return { ok: false, reason: "Paketin kökünde index.html olmalı." };

  const assets: GameAsset[] = paths.map((p) => {
    const b = entries[prefix + p]!;
    return { path: p, bytes: b, ...contentTypeOf(p) };
  });
  const totalBytes = assets.reduce((n, a) => n + a.bytes.byteLength, 0);
  // Bildirilen boyut yalan söylemiş olabilir; gerçek toplam da denetlenir.
  if (totalBytes > GAME_LIMITS.maxUnpackedBytes) return { ok: false, reason: "Açılmış paket en fazla 150 MB olabilir." };
  return { ok: true, kind: "zip", entryPath: "index.html", assets, totalBytes };
}

/** Dış bağlantı yalnızca https. */
export function safeExternalUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" && !u.username && !u.password ? u.toString() : null;
  } catch {
    return null;
  }
}
