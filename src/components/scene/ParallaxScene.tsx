"use client";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * Kaydırmayı --scroll (px) ve --progress (0–1) CSS değişkenlerine yazar; katmanlar CSS'te
 * farklı katsayılarla kayar. Kaydırma sürerken data-scrolling="true" (Dino koşar).
 * İmleç konumu (-1…1) yumuşatılarak --px/--py'ye yazılır: katmanlar derinliklerine göre kayar,
 * sahne hafifçe eğilir (3B). Yalnızca hassas işaretçide ve hareket açıkken; dokunmatikte kapalı.
 */
export function ParallaxScene({ children, label }: { children: ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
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

    // İmleç eğimi: hedefe doğru her karede %8 yaklaş; durunca döngüyü bırak.
    const fine = matchMedia("(pointer: fine)").matches;
    let tx = 0, ty = 0, cx = 0, cy = 0, tilt = 0;
    const step = () => {
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      el.style.setProperty("--px", cx.toFixed(4));
      el.style.setProperty("--py", cy.toFixed(4));
      tilt = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.001 ? requestAnimationFrame(step) : 0;
    };
    const onMove = (e: PointerEvent) => {
      if (root.dataset.motion !== "on" || root.dataset.intro === "play" || window.scrollY > el.offsetHeight) return;
      tx = (e.clientX / window.innerWidth) * 2 - 1;
      ty = (e.clientY / window.innerHeight) * 2 - 1;
      if (!tilt) tilt = requestAnimationFrame(step);
    };
    const onLeave = () => { tx = 0; ty = 0; if (!tilt) tilt = requestAnimationFrame(step); };
    if (fine) {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
    }
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(frame); cancelAnimationFrame(tilt); clearTimeout(idle);
    };
  }, []);
  return <div ref={ref} className="parallax" data-scrolling="false" role="img" aria-label={label}>{children}</div>;
}
