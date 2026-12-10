"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Countdown } from "@/components/ui/Countdown";
import { Dino } from "@/components/ui/Dino";

type Props = {
  eventId: string; eventName: string; theme: string | null; serverNow: string;
  themeRevealAt: string | null; jamStartsAt: string | null; jamEndsAt: string | null;
  extensions: { minutes: number; reason: string }[]; hasTeam: boolean;
};

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" }) : "—");

/** SCR-12: tema açılışı ve geri sayım. Tema istemci saatiyle değil, sunucunun yanıtıyla açılır (AT-11). */
export function JamArena(p: Props) {
  const [skew] = useState(() => new Date(p.serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => new Date(p.serverNow).getTime());
  const [theme, setTheme] = useState(p.theme);
  const [endsAt, setEndsAt] = useState(p.jamEndsAt);
  const [overlay, setOverlay] = useState(false);
  const [polling, setPolling] = useState<"idle" | "busy" | "failed">("idle");
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + skew), 1000);
    return () => clearInterval(t);
  }, [skew]);

  const fetchState = useCallback(async () => {
    const r = await fetch(`/api/etkinlikler/${p.eventId}/jam`, { cache: "no-store" });
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()) as { theme: string | null; jamEndsAt: string | null };
  }, [p.eventId]);

  const revealAt = p.themeRevealAt ? new Date(p.themeRevealAt).getTime() : null;
  const due = !theme && revealAt !== null && now >= revealAt;

  // Geri sayım bitti: sunucuya sor (en çok 5 deneme, 2 sn arayla). "attempt" yalnızca "Tekrar dene" ile artar;
  // durum (polling) bağımlılıklarda değil, yoksa setPolling effect'i yeniden çalıştırıp döngüyü iptal eder.
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!due) return;
    let cancelled = false;
    setPolling("busy");
    (async () => {
      for (let i = 0; i < 5 && !cancelled; i++) {
        try {
          const s = await fetchState();
          if (s.theme) { if (!cancelled) { setTheme(s.theme); setEndsAt(s.jamEndsAt); setOverlay(true); setPolling("idle"); } return; }
        } catch { /* bir sonraki denemede */ }
        await new Promise((r) => setTimeout(r, 2000));
      }
      if (!cancelled) setPolling("failed");
    })();
    return () => { cancelled = true; };
  }, [due, attempt, fetchState]);

  // Jam sürerken bitiş zamanını tazele: organizatör uzatırsa geri sayım güncellenir.
  useEffect(() => {
    if (!theme) return;
    const t = setInterval(() => { fetchState().then((s) => setEndsAt(s.jamEndsAt)).catch(() => {}); }, 60_000);
    return () => clearInterval(t);
  }, [theme, fetchState]);

  useEffect(() => {
    if (!overlay) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOverlay(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [overlay]);

  const serverNow = new Date(now).toISOString();
  const start = p.jamStartsAt ? new Date(p.jamStartsAt).getTime() : null;
  const end = endsAt ? new Date(endsAt).getTime() : null;
  const ended = end !== null && now >= end;

  if (!p.themeRevealAt && !p.jamStartsAt) {
    return (
      <div className="checkin">
        <Dino pose="look" size={168} label="Etrafa bakan Dino" />
        <p>Jam takvimi henüz açıklanmadı. Tarihler belli olunca geri sayım burada başlayacak.</p>
      </div>
    );
  }

  return (
    <div className="arena">
      {!theme ? (
        <section className="arena__stage" aria-labelledby="arena-title">
          <Dino pose={due ? "jump" : "run"} size={168} label={due ? "Zıplayan Dino" : "Koşan Dino"} />
          <h2 id="arena-title" className="sr-only">Tema açılışı</h2>
          {due ? (
            polling === "failed"
              ? <div className="arena__wait"><p>Tema şu an alınamadı.</p><button type="button" className="pixel-btn pixel-btn--primary" onClick={() => setAttempt((n) => n + 1)}>Tekrar dene</button></div>
              : <p className="arena__wait" role="status">Tema geliyor…</p>
          ) : revealAt !== null && <Countdown target={p.themeRevealAt!} serverNow={serverNow} label="TEMA AÇIKLANIYOR" />}
          <p className="field__help">Tema açıklanma: {fmt(p.themeRevealAt)} · Jam: {fmt(p.jamStartsAt)} – {fmt(endsAt)}</p>
        </section>
      ) : (
        <section className="arena__stage" aria-labelledby="arena-theme">
          <p className="eyebrow">{p.eventName} teması</p>
          <h2 id="arena-theme" className="arena__theme">{theme}</h2>
          {ended ? <p className="arena__over">JAM BİTTİ · Teslim kilitlendi. <Link href="/takim/oyun">Oyun kaydını gör</Link></p>
            : start !== null && now < start ? <Countdown target={p.jamStartsAt!} serverNow={serverNow} label="JAM BAŞLANGICINA" />
            : end !== null ? <><Countdown target={endsAt!} serverNow={serverNow} label="JAM BİTİŞİNE" /><Link className="pixel-btn pixel-btn--primary" href="/takim/oyun">SAVE GAME</Link></> : null}
          {p.extensions.length > 0 && (
            <ul className="arena__ext" aria-label="Süre uzatmaları">
              {p.extensions.map((x, i) => <li key={i}><span className="badge badge--cyan">+{x.minutes} DK</span> {x.reason}</li>)}
            </ul>
          )}
          {p.hasTeam && <Link className="pixel-btn pixel-btn--primary" href="/takim">Takım üssüne git</Link>}
        </section>
      )}

      {overlay && theme && (
        <div className="level-start" role="dialog" aria-modal="true" aria-labelledby="level-start-title">
          <p id="level-start-title" className="level-start__title">LEVEL START</p>
          <p className="level-start__theme" aria-live="assertive">
            <span className="sr-only">Jam teması: {theme}</span>
            <span aria-hidden="true">{[...theme].map((ch, i) => <span key={i} className="level-start__ch" style={{ ["--i" as string]: i }}>{ch === " " ? " " : ch}</span>)}</span>
          </p>
          <Dino pose="jump" size={112} label="Zıplayan Dino" />
          <button ref={closeRef} type="button" className="pixel-btn pixel-btn--primary" onClick={() => setOverlay(false)}>Arenaya dön</button>
        </div>
      )}
    </div>
  );
}
