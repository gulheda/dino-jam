"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { checkInAction } from "@/app/actions/attendance";
import { Dino } from "@/components/ui/Dino";
import { Alert } from "@/components/ui/Form";

type State = { kind: "loading" } | { kind: "ok"; title: string; late: boolean } | { kind: "error"; text: string; code?: string };

/** SCR-09 okut: sayfa açılınca kodu bir kez gönderir (QR ömrü kısa; bekletmeyiz). */
export function CheckIn({ code }: { code: string }) {
  const [st, setSt] = useState<State>({ kind: "loading" });
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    void checkInAction(code).then((r) => setSt(r.ok ? { kind: "ok", title: r.data.sessionTitle, late: r.data.status === "late" } : { kind: "error", text: r.error, code: r.code }));
  }, [code]);

  if (st.kind === "loading") return <div className="checkin" aria-busy="true"><Dino pose="run" size={168} label="Koşan Dino" /><p>Yoklaman gönderiliyor…</p></div>;
  if (st.kind === "ok") return (
    <div className="checkin">
      <Dino pose="jump" size={168} label="Zıplayan Dino" />
      <Alert tone="ok">Yoklaman alındı: <strong>{st.title}</strong>{st.late && " · geç olarak kaydedildi"}</Alert>
      <Link className="pixel-btn pixel-btn--secondary" href="/panel">Panele dön</Link>
    </div>
  );
  return (
    <div className="checkin">
      <Dino pose="scratch" size={168} label="Başını kaşıyan Dino" />
      <Alert tone="error">{st.text}</Alert>
      <p className="field__help">{st.code === "invalid_token" ? "Ekrandaki kod her yarım dakikada bir değişir; kameranla güncel kodu yeniden okut." : "Sorun sürerse eğitmenine söyle; yoklamanı elle işaretleyebilir."}</p>
      <Link className="pixel-btn pixel-btn--secondary" href="/panel">Panele dön</Link>
    </div>
  );
}
