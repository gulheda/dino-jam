"use client";

import { useRef, useState } from "react";

/**
 * İzole HTML5 oynatıcı (SCR-14, FR-12.3). Oyun ayrı origin'den, allow-same-origin
 * olmadan yüklenir; ana sitenin çerezine, depolamasına ve DOM'una erişemez.
 * Oyun kodu kullanıcı "OYNA" demeden çalışmaz.
 */
export function GamePlayer({ title, src, autoStart = false }: { title: string; src: string; autoStart?: boolean }) {
  const [started, setStarted] = useState(autoStart);
  const box = useRef<HTMLDivElement>(null);
  return (
    <div className="player">
      <div className="player__frame" ref={box}>
        {started ? (
          <iframe
            className="player__iframe"
            src={src}
            title={`${title} oyunu`}
            sandbox="allow-scripts allow-pointer-lock"
            allow="fullscreen; gamepad; autoplay"
            referrerPolicy="no-referrer"
          />
        ) : (
          <button type="button" className="player__cover" onClick={() => setStarted(true)}>
            <span className="player__play" aria-hidden="true">▶</span>
            <span>OYNA</span>
          </button>
        )}
      </div>
      <div className="player__bar">
        <small className="field__help">Oyun izole bir alanda çalışır; hesabına ve bu siteye erişemez.</small>
        {started && (
          <button type="button" className="pixel-btn pixel-btn--secondary" onClick={() => box.current?.requestFullscreen?.()}>
            Tam ekran
          </button>
        )}
      </div>
    </div>
  );
}
