/**
 * Kullanıcı yüklemesi bir dosyayı güvenli başlıklarla döndürür (medya duvarı, oyun görselleri).
 * Tür sunucuda belirlenmiştir; içerik koklanmaz, betik çalışmaz. Video ileri sarma için tek aralıklı Range (RFC 9110).
 */
export function fileResponse(req: Request, f: { bytes: Uint8Array; contentType: string; public: boolean }) {
  const total = f.bytes.byteLength;
  const headers: Record<string, string> = {
    "Cache-Control": f.public ? "public, max-age=300" : "private, no-store",
    "Content-Type": f.contentType,
    "Content-Disposition": "inline",
    "Content-Security-Policy": "sandbox; default-src 'none'",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Accept-Ranges": "bytes",
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : Math.max(0, total - Number(range[2]));
    let end = range[1] && range[2] ? Math.min(Number(range[2]), total - 1) : total - 1;
    if (!range[1]) end = total - 1;
    if (start >= total || start > end) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${total}` } });
    start = Math.max(0, start);
    return new Response(Buffer.from(f.bytes.subarray(start, end + 1)), {
      status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${total}`, "Content-Length": String(end - start + 1) },
    });
  }
  return new Response(Buffer.from(f.bytes), { headers: { ...headers, "Content-Length": String(total) } });
}
