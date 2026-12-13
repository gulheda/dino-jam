/**
 * Uygulama sayfalarının içerik güvenliği politikası (NFR-SEC.5). Betikler yalnızca istek başına üretilen
 * nonce ile çalışır ('strict-dynamic': Next'in yüklediği parçalar güvenilir sayılır). Satır içi `style`
 * öznitelikleri (tema değişkenleri, çubuk genişlikleri) nonce taşıyamadığı için style-src 'unsafe-inline'.
 * Oyunlar ayrı origin'de (PLAY_ORIGIN) ve kendi sandbox CSP'leriyle sunulur; burada yalnızca çerçeve izni.
 */
export function buildCsp(opts: { nonce: string; dev: boolean; playOrigin?: string; https?: boolean }) {
  const play = opts.playOrigin?.replace(/\/$/, "");
  const directives: [string, string[]][] = [
    ["default-src", ["'self'"]],
    ["script-src", ["'self'", `'nonce-${opts.nonce}'`, "'strict-dynamic'", ...(opts.dev ? ["'unsafe-eval'"] : [])]],
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:"]],
    ["media-src", ["'self'", "blob:"]],
    ["font-src", ["'self'"]],
    ["connect-src", ["'self'", ...(opts.dev ? ["ws:"] : [])]],
    ["frame-src", ["'self'", ...(play ? [play] : [])]],
    ["worker-src", ["'self'", "blob:"]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'"]],
    ["frame-ancestors", ["'none'"]],
  ];
  const parts = directives.map(([k, v]) => `${k} ${v.join(" ")}`);
  if (opts.https) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}
