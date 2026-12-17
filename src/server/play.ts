import type { Db } from "./db/client";
import { appOriginEnv } from "@/lib/app-origin";
import { resolvePlayAsset } from "./services/games";
import type { BlobStore } from "./storage";

export type PlayEnv = { playOrigin: string; appOrigin: string };

/**
 * Oyun alanı ayarı. Üretimde PLAY_ORIGIN ayrı alan adıdır (play. alt alanı);
 * yerelde ana site localhost iken 127.0.0.1 kullanılır: farklı origin, çerez paylaşılmaz.
 */
export function playEnv(): PlayEnv {
  return { playOrigin: (process.env.PLAY_ORIGIN ?? "").replace(/\/$/, ""), appOrigin: appOriginEnv() };
}

export function playUrl(env: PlayEnv, key: string, entry: string) {
  return `${env.playOrigin}/oyna/${key}/${entry.split("/").map(encodeURIComponent).join("/")}`;
}

const notFound = () => new Response("Bulunamadı", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" } });

/**
 * Oyun dosyasını sunar (FR-12.3, AT-23). Oturum ve çerez hiç okunmaz.
 * CSP `sandbox` belgeyi doğrudan açılsa bile opak origin'e koyar; allow-same-origin verilmez.
 */
export async function servePlayAsset(db: Db, store: BlobStore, req: Request, key: string, segments: string[], env: PlayEnv = playEnv()) {
  if (env.playOrigin) {
    const host = req.headers.get("host") ?? new URL(req.url).host;
    if (host !== new URL(env.playOrigin).host) return notFound();
  }
  const asset = await resolvePlayAsset(db, store, key, segments.join("/"));
  if (!asset) return notFound();
  const headers = new Headers({
    "Content-Type": asset.contentType,
    "Content-Length": String(asset.bytes.byteLength),
    "Content-Security-Policy": `sandbox allow-scripts allow-pointer-lock; frame-ancestors ${env.appOrigin || "'self'"}`,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Resource-Policy": "cross-origin",
    // Opak origin'deki oyun kendi dosyalarını fetch/XHR ile çekebilsin (Unity, ES modülleri); kimlik bilgisi taşınmaz.
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "private, max-age=300",
  });
  if (asset.contentEncoding) headers.set("Content-Encoding", asset.contentEncoding);
  return new Response(asset.bytes as BodyInit, { status: 200, headers });
}
