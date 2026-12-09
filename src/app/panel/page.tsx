import type { Metadata } from "next";
import Link from "next/link";
import { PanelBar } from "@/components/auth/PanelBar";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { Alert } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { ROLE_LABEL } from "@/lib/format";
import { can } from "@/server/auth/can";
import { requireUser } from "@/server/auth/current";

export const metadata: Metadata = { title: "Panel" };
export const dynamic = "force-dynamic";

const ROLE_HINT: Record<string, string> = {
  applicant: "Başvurunun durumunu buradan takip edeceksin.",
  participant: "Bölüm haritan, görevlerin ve XP'n burada açılacak.",
  instructor: "Oturumların, yoklama ve ödev değerlendirme burada.",
  assistant_instructor: "Ustana yardımcı olduğun oturumlar burada.",
  jury: "Sana atanan oyunlar ve puanlama formu burada.",
  organizer: "Etkinlik kontrol odası: başvurular, takvim, duyurular.",
  admin: "Ana bilgisayar: kullanıcılar, roller ve sistem ayarları.",
};

export default async function PanelPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const s = await requireUser("/panel");
  const { m } = await searchParams;
  const active = s.roles.find((r) => r.role === s.session.activeRole && r.eventId === s.session.activeEventId);
  return (
    <>
      <TopBar />
      <main id="icerik" className="panel">
        <PanelBar s={s} />
        <div className="container panel__body">
          {m === "sifre" && <Alert tone="ok">Şifren değiştirildi. Diğer cihazlardaki oturumların kapatıldı.</Alert>}
          <p className="eyebrow">Lobi</p>
          <h1 className="section-title">Hoş geldin, {s.user.fullName.split(" ")[0]}</h1>
          {active ? (
            <HudCard active title={active.eventName ?? "Tüm sistem"} badge={<span className="badge badge--neon">{ROLE_LABEL[active.role]}</span>}>
              <p>{ROLE_HINT[active.role]}</p>
              <div className="admin-grid__actions">
                {(active.role === "organizer" || active.role === "admin") && <Link className="pixel-btn pixel-btn--primary" href={active.eventId ? `/yonetim/etkinlikler/${active.eventId}` : "/yonetim/etkinlikler"}>Kontrol odası → Etkinlik</Link>}
                {can(s.actor, "system.manage") && <Link className="pixel-btn pixel-btn--secondary" href="/yonetim/kullanicilar">Ana bilgisayar → Kullanıcılar</Link>}
              </div>
            </HudCard>
          ) : (
            <div className="empty">
              <Dino pose="look" size={112} label="Etrafa bakan Dino" />
              <p>Henüz bir etkinlikte rolün yok. Başvurun kabul edildiğinde karakterin burada belirecek.</p>
              <Link className="pixel-btn pixel-btn--primary" href="/basvuru">Başvuru formu</Link>
            </div>
          )}
          <p className="panel__links"><Link href="/sifre-degistir">Şifremi değiştir</Link></p>
        </div>
      </main>
    </>
  );
}
