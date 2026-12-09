"use client";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * Bölüm görünür olunca 3B dönüşle belirir. Betik yoksa ya da hareket kapalıysa içerik
 * doğrudan görünür: gizleme yalnızca istemci "pending" yazınca başlar.
 */
export function Reveal3D({ className, children, label }: { className: string; children: ReactNode; label?: string }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || document.documentElement.dataset.motion !== "on" || !("IntersectionObserver" in window)) return;
    el.dataset.reveal = "pending";
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { el.dataset.reveal = "in"; io.disconnect(); }
    }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <section ref={ref} className={className} aria-label={label}>{children}</section>;
}
