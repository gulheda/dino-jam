"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { issueQrAction } from "@/app/actions/attendance";
import { Dino } from "@/components/ui/Dino";
import { Alert } from "@/components/ui/Form";

type Qr = { svg: string; url: string; expiresAt: number; ttlSeconds: number };

/** SCR-09 göster: süreli QR + geri sayan "can barı". Kod süresi dolmadan yenilenir; liste her turda tazelenir. */
export function QrDisplay({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [qr, setQr] = useState<Qr | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(0);
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const r = await issueQrAction(sessionId);
    busy.current = false;
    if (r.ok) { setQr(r.data); setError(null); router.refresh(); }
    else { setError(r.error); setRunning(false); }
  }, [sessionId, router]);

  useEffect(() => {
    if (!running) return;
    void refresh();
  }, [running, refresh]);

  useEffect(() => {
    if (!running || !qr) return;
    const t = setInterval(() => {
      const ms = qr.expiresAt - Date.now();
      setLeft(Math.max(0, ms));
      // Süre dolmadan 2 sn önce yeni kod: okutma sırasında kod değişse de eski kod süresi bitene kadar geçerli.
      if (ms < 2000) void refresh();
    }, 250);
    return () => clearInterval(t);
  }, [running, qr, refresh]);

  const pct = qr ? Math.max(0, Math.min(100, (left / (qr.ttlSeconds * 1000)) * 100)) : 0;
  const secs = Math.ceil(left / 1000);

  return (
    <div className="qr">
      {error && <Alert tone="error">{error}</Alert>}
      {!running ? (
        <div className="qr__idle">
          <Dino pose="look" size={112} label="Bekleyen Dino" />
          <p>Yoklamayı başlatınca ekranda her {qr?.ttlSeconds ?? 30} saniyede bir yenilenen QR kodu belirir. Katılımcılar telefon kamerasıyla okutur.</p>
          <button type="button" className="pixel-btn pixel-btn--primary" onClick={() => setRunning(true)}>{error ? "Yeniden dene" : "Yoklamayı başlat"}</button>
        </div>
      ) : !qr ? (
        <div className="qr__idle" aria-busy="true"><Dino pose="run" size={112} label="Koşan Dino" /><p>Kod hazırlanıyor…</p></div>
      ) : (
        <>
          <div className="qr__code" role="img" aria-label={`Yoklama QR kodu, ${qr.ttlSeconds} saniye geçerli`} dangerouslySetInnerHTML={{ __html: qr.svg }} />
          <div className={`qr__life${secs <= 5 ? " is-low" : ""}`} aria-hidden="true"><div className="qr__life-fill" style={{ width: `${pct}%` }} /></div>
          <p className="qr__meta"><span className="font-mono">{secs} sn</span> · kod kendiliğinden yenilenir</p>
          <button type="button" className="pixel-btn pixel-btn--secondary" onClick={() => { setRunning(false); setQr(null); }}>Yoklamayı durdur</button>
        </>
      )}
    </div>
  );
}
