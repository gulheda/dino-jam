"use client";
import { useEffect, useState } from "react";

const pad = (n: number) => String(n).padStart(2, "0");

/** Sunucu saatine göre geri sayım: istemci saati yanlış olsa bile aradaki fark düzeltilir. */
export function Countdown({ target, serverNow, label }: { target: string; serverNow: string; label: string }) {
  const [skew] = useState(() => new Date(serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => new Date(serverNow).getTime());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + skew), 1000);
    return () => clearInterval(t);
  }, [skew]);
  const left = Math.max(0, new Date(target).getTime() - now);
  const s = Math.floor(left / 1000);
  const parts = [["GÜN", Math.floor(s / 86400)], ["SAAT", Math.floor(s / 3600) % 24], ["DK", Math.floor(s / 60) % 60], ["SN", s % 60]] as const;
  return (
    <div className="countdown" role="timer" aria-label={`${label}: ${parts.map(([u, v]) => `${v} ${u}`).join(" ")}`}>
      <p className="countdown__label">{label}</p>
      <div className="countdown__cells" aria-hidden="true">
        {parts.map(([unit, v]) => (
          <div key={unit} className="countdown__cell chamfer">
            <span className="countdown__num">{pad(v)}</span>
            <span className="countdown__unit">{unit}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
