"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Hedef zamana gelince sayfayı sunucudan yeniden çizer (sunucu saatine göre). */
export function RefreshAt({ target, serverNow }: { target: string; serverNow: string }) {
  const router = useRouter();
  useEffect(() => {
    const skew = new Date(serverNow).getTime() - Date.now();
    const ms = new Date(target).getTime() - (Date.now() + skew);
    if (ms > 2_147_000_000) return;
    const t = setTimeout(() => router.refresh(), Math.max(0, ms) + 800);
    return () => clearTimeout(t);
  }, [target, serverNow, router]);
  return null;
}
