"use client";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * Kaydırmayı --scroll (px) ve --progress (0–1) CSS değişkenlerine yazar; katmanlar CSS'te
 * farklı katsayılarla kayar. Kaydırma sürerken data-scrolling="true" (Dino koşar).
 * Hareket kapalıysa CSS dönüşümleri devre dışı bırakır.
 */
export function ParallaxScene({ children, label }: { children: ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    let idle: ReturnType<typeof setTimeout>;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      el.style.setProperty("--scroll", String(y));
      el.style.setProperty("--progress", String(Math.min(1, y / Math.max(1, el.offsetHeight))));
    };
    const onScroll = () => {
      el.dataset.scrolling = "true";
      clearTimeout(idle);
      idle = setTimeout(() => (el.dataset.scrolling = "false"), 160);
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); clearTimeout(idle); };
  }, []);
  return <div ref={ref} className="parallax" data-scrolling="false" role="img" aria-label={label}>{children}</div>;
}
