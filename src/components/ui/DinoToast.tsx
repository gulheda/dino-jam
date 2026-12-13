"use client";

import { useEffect, useState } from "react";
import { Dino } from "./Dino";

type Achievement = { id: string; title: string; unlocked: boolean };

/**
 * "BAŞARIM AÇILDI" bildirimi (SCR-07 başarı durumu). Yeni açılan başarımlar bu tarayıcıda bir kez
 * gösterilir (localStorage); sunucuya bir şey yazılmaz. Ekran okuyucuya `role="status"` ile okunur.
 */
export function DinoToast({ scope, achievements }: { scope: string; achievements: Achievement[] }) {
  const [fresh, setFresh] = useState<Achievement[]>([]);

  useEffect(() => {
    const key = `dino-ach:${scope}`;
    let seen: string[] = [];
    try { seen = JSON.parse(localStorage.getItem(key) ?? "[]") as string[]; } catch { seen = []; }
    const unlocked = achievements.filter((a) => a.unlocked);
    const news = unlocked.filter((a) => !seen.includes(a.id));
    try { localStorage.setItem(key, JSON.stringify(unlocked.map((a) => a.id))); } catch { /* depolama kapalı: her ziyarette gösterilmez */ }
    if (!news.length) return;
    setFresh(news);
    const t = setTimeout(() => setFresh([]), 6000);
    return () => clearTimeout(t);
  }, [scope, achievements]);

  return (
    <div className="dino-toast-wrap" role="status" aria-live="polite">
      {fresh.length > 0 && (
        <div className="dino-toast hud-card chamfer hud-card--active">
          <Dino pose="jump" size={56} label="" />
          <div>
            <p className="dino-toast__kicker">BAŞARIM AÇILDI</p>
            <p className="dino-toast__title">{fresh[0]!.title}{fresh.length > 1 ? ` +${fresh.length - 1}` : ""}</p>
          </div>
          <button type="button" className="dino-toast__close" onClick={() => setFresh([])} aria-label="Bildirimi kapat">×</button>
        </div>
      )}
    </div>
  );
}
