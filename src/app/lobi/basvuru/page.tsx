import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { Alert } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { StatusBadge, type Status } from "@/components/ui/StatusBadge";
import { shortDate } from "@/lib/format";
import { getDb } from "@/server/db/client";
import { getApplicationStatus } from "@/server/services/application";

export const metadata: Metadata = { title: "Başvuru durumu", referrer: "no-referrer", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const BADGE: Record<string, [Status, string]> = {
  submitted: ["pending", "BEKLİYOR"], under_review: ["upcoming", "İNCELENİYOR"], accepted: ["approved", "KABUL"],
  waitlisted: ["upcoming", "YEDEK"], rejected: ["rejected", "RET"], confirmed: ["done", "KATILIM ONAYLANDI"], declined: ["locked", "VAZGEÇİLDİ"],
};
const PATH = ["Gönderildi", "İnceleme", "Sonuç", "Katılım onayı"];
const STEP: Record<string, number> = { submitted: 0, under_review: 1, accepted: 2, waitlisted: 2, rejected: 2, confirmed: 3, declined: 3 };

export default async function LobbyStatusPage({ searchParams }: { searchParams: Promise<{ k?: string; yeni?: string }> }) {
  const { k, yeni } = await searchParams;
  const app = await getApplicationStatus(await getDb(), k);
  const [badge, label]: [Status, string] = (app && BADGE[app.status]) || ["pending", ""];
  const current = app ? STEP[app.status] ?? 0 : 0;
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner">
          <p className="eyebrow">SCR-06 · Lobi</p>
          {!app ? (
            <>
              <h1 className="auth__title">BAŞVURU DURUMU</h1>
              <div className="empty">
                <Dino pose="look" size={112} label="Etrafa bakan Dino" />
                <p>Bu takip bağlantısı geçersiz. Başvuru e-postandaki bağlantıyı eksiksiz açtığından emin ol.</p>
                <Link className="pixel-btn pixel-btn--secondary" href="/">Ana sayfa</Link>
              </div>
            </>
          ) : (
            <>
              <h1 className="auth__title">{yeni ? "KARAKTERİN OLUŞTURULDU!" : "BAŞVURU DURUMU"}</h1>
              {yeni && (
                <div className="apply__success">
                  <Dino pose="jump" size={112} label="Zıplayan Dino" />
                  <Alert tone="ok">Başvurun alındı. Bu sayfanın bağlantısını e-postana da gönderdik; durumunu buradan takip edebilirsin. Bağlantıyı kimseyle paylaşma.</Alert>
                </div>
              )}
              <HudCard active title={`${app.eventName} · #${app.id.slice(0, 8).toUpperCase()}`} badge={<StatusBadge status={badge} label={label} />}>
                <p>Merhaba {app.fullName.split(" ")[0]}, başvurun {shortDate(app.createdAt)} tarihinde alındı.</p>
                <ol className="lobby-path" aria-label="Başvuru yolu">
                  {PATH.map((p, i) => (
                    <li key={p} className={i < current ? "is-done" : i === current ? "is-current" : ""} aria-current={i === current ? "step" : undefined}>{p}</li>
                  ))}
                </ol>
                {app.resultAt && current < 2 && <p>Sonuçlar en geç <strong>{shortDate(app.resultAt)}</strong> tarihinde açıklanır.</p>}
                {app.status === "accepted" && <p>Tebrikler! Katılımını onaylama bağlantısı e-postana gönderilecek.</p>}
              </HudCard>
            </>
          )}
        </div>
      </main>
    </>
  );
}
