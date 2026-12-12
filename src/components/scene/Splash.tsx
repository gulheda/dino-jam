"use client";
import { useEffect, useRef } from "react";
import { Dino } from "../ui/Dino";
import { LogoIntro } from "./LogoIntro";

const COLS = 12;
const ROWS = 8;
const TOTAL_MS = 4700;

/** Karoların erime gecikmesi: merkezden dışa, mesafeye göre azalan aralık (dalga) + küçük sapma. */
const TILES = Array.from({ length: COLS * ROWS }, (_, i) => {
  const x = (i % COLS) + 0.5 - COLS / 2;
  const y = Math.floor(i / COLS) + 0.5 - ROWS / 2;
  const d = Math.hypot(x / (COLS / 2), y / (ROWS / 2)) / Math.SQRT2; // 0..1
  const jitter = ((i * 7919) % 97) / 97;
  return Math.round(Math.sqrt(d) * 560 + jitter * 110);
});

/**
 * Açılış animasyonu (her oturumun ilk ana sayfa açılışında; /?intro ile yeniden oynar). <html data-intro="play"> değerini
 * layout'taki satır içi betik ilk boyamadan önce koyar; hareket kapalıysa hiç oynamaz.
 * Tıklama veya herhangi bir tuş anında atlar ve sahneyi son hâline getirir.
 */
export function Splash({ title }: { title: string }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.intro !== "play") return;
    const detach = () => {
      if (timer.current) clearTimeout(timer.current);
      window.removeEventListener("keydown", finish);
      document.removeEventListener("animationend", onEnd);
    };
    // Bitiş: Dino'nun iniş animasyonu gerçekten bitince (CSS zaman çizelgesi esas alınır).
    function finish() {
      detach();
      // 3B açılıştan sonra piksel sahne yeniden kurulur (katmanlar + Dino'nun düşüşü)
      if (invite()) {
        root.dataset.reveal = "soft"; // 3B başlık gerçek başlığın yerine oturdu: katmanlar yerinde, başlık görünür, Dino düşer
        setTimeout(() => { delete root.dataset.reveal; }, 3200);
      }
      root.dataset.intro = "done";
      // Açılış oturum başına bir kez oynar: aynı sekmede ana sayfaya dönünce tekrar etmez (yeniden: /?intro)
      try { sessionStorage.setItem("intro-seen", "1"); } catch { /* depolama kapalı: her seferinde oynar */ }
    }
    // 3B açılış oynuyorsa bitişi o belirler (kendi yedek zamanlayıcısı var).
    const invite = () => document.querySelector<HTMLElement>(".splash")?.dataset.intro3d === "on";
    function onEnd(e: AnimationEvent) { if (e.animationName === "dino-drop" && !invite()) finish(); }
    document.addEventListener("animationend", onEnd);
    window.addEventListener("keydown", finish);
    // Yedek: animasyon olayı gelmezse (sekme arka plandaysa vb.)
    timer.current = setTimeout(() => { if (!invite()) finish(); }, TOTAL_MS + 2000);
    (window as unknown as { __dinoSkip?: () => void }).__dinoSkip = finish;
    // Söküm yalnızca dinleyicileri temizler; animasyonu bitirmez (React Strict Mode çift kurulum yapar).
    return detach;
  }, []);

  return (
    <div className="splash" aria-hidden="true" onClick={() => (window as unknown as { __dinoSkip?: () => void }).__dinoSkip?.()}>
      <LogoIntro onDone={() => (window as unknown as { __dinoSkip?: () => void }).__dinoSkip?.()} />
      <p className="intro3d__hint">Atlamak için bir tuşa bas ya da tıkla</p>
      <div className="splash__tiles">
        {TILES.map((d, i) => <span key={i} style={{ ["--d" as string]: `${d}ms` }} />)}
      </div>
      <div className="splash__boot">
        <p className="splash__title">{title}</p>
        <p className="splash__sub">OYUN GELİŞTİRME KAMPI + GAME JAM</p>
        <div className="splash__bar">
          <div className="splash__fill">
            <span className="splash__runner"><Dino pose="run" size={56} label="" /></span>
          </div>
        </div>
        <div className="splash__status" aria-hidden="true">
          <span>KAMPÜS YÜKLENİYOR…</span>
          <span>SAAT KULESİ KURULUYOR…</span>
          <span>TEKNOKENT IŞIKLARI YANIYOR…</span>
          <span>DİNO HAZIRLANIYOR…</span>
        </div>
        <p className="splash__hint">Atlamak için bir tuşa bas</p>
      </div>
    </div>
  );
}
