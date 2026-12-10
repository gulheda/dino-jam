import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { HudCard } from "@/components/ui/HudCard";
import { getDb } from "@/server/db/client";
import { listOutbox } from "@/server/services/mail";

export const metadata: Metadata = { title: "Geliştirme posta kutusu", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Yalnızca geliştirme: gönderilecek e-postaları gösterir (sıfırlama/aktivasyon bağlantılarını denemek için). */
export default async function DevMailPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const mails = await listOutbox(await getDb());
  return (
    <>
      <TopBar />
      <main id="icerik" className="panel">
        <div className="container panel__body">
          <p className="eyebrow">Yalnızca geliştirme</p>
          <h1 className="section-title">Posta kutusu</h1>
          {mails.length === 0 ? (
            <div className="empty"><Dino pose="look" size={112} label="Etrafa bakan Dino" /><p>Henüz e-posta yok. Şifremi unuttum formunu dene.</p></div>
          ) : (
            <ul className="mail-list">
              {mails.map((m) => (
                <li key={m.id}>
                  <HudCard title={m.template} badge={<span className="badge badge--muted">{m.status}</span>}>
                    <p className="font-mono">{m.toAddress} · {m.createdAt.toLocaleString("tr-TR")}</p>
                    <p><strong>{m.rendered.subject}</strong></p>
                    <pre className="mail-body">{m.rendered.text}</pre>
                    {Object.entries(m.payload).filter(([, v]) => v.startsWith("/")).map(([k, v]) => <p key={k}><a href={v}>{v.split("?")[0]} bağlantısını aç</a></p>)}
                  </HudCard>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </>
  );
}
