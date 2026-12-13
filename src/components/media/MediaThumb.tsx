/** Medya küçük resmi/oynatıcısı. Dosya her zaman /api/medya/<id> üzerinden, sunucunun belirlediği türle gelir. */
export function MediaThumb({ id, kind, caption, controls = false }: { id: string; kind: "photo" | "video"; caption: string; controls?: boolean }) {
  const src = `/api/medya/${id}`;
  const alt = caption || (kind === "video" ? "Kamptan video" : "Kamptan fotoğraf");
  if (kind === "video") {
    return controls
      ? <video className="media__file" src={src} controls preload="metadata" playsInline aria-label={alt} />
      : <video className="media__file" src={`${src}#t=0.1`} muted preload="metadata" playsInline aria-label={alt} />;
  }
  // eslint-disable-next-line @next/next/no-img-element -- kullanıcı yüklemesi, boyutu bilinmiyor; next/image optimizasyonu kapalı kalmalı
  return <img className="media__file" src={src} alt={alt} loading="lazy" decoding="async" />;
}
