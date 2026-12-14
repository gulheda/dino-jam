import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { respondAction } from "@/app/actions/admission";
import { ActionForm, Alert, CheckField, SubmitButton } from "@/components/ui/Form";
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
                <ul className="lobby-checks" aria-label="Doğrulama">
                  <li>{app.emailVerifiedAt ? "✓ E-posta adresin doğrulandı." : "E-posta adresin doğrulanmadı."}</li>
                  <li>{app.studentVerifiedAt ? "✓ Öğrenciliğin transkriptinden onaylandı." : "Öğrenciliğin organizatörlerin transkript incelemesini bekliyor."}</li>
                </ul>
                {app.canEdit && (
                  <p>Başvuru dönemi {app.applicationClosesAt ? <><strong>{shortDate(app.applicationClosesAt)}</strong> tarihine kadar</> : "boyunca"} bilgilerini güncelleyebilirsin.{" "}
                    <Link className="pixel-btn pixel-btn--secondary" href={`/lobi/basvuru/duzenle?k=${encodeURIComponent(k ?? "")}`}>Başvurumu güncelle</Link></p>
                )}
                {app.resultAt && current < 2 && <p>Sonuçlar en geç <strong>{shortDate(app.resultAt)}</strong> tarihinde açıklanır.</p>}
                {app.status === "waitlisted" && <p>Yedek listesindesin{app.waitlistRank ? <> · sıra <strong className="font-mono">{app.waitlistRank}</strong></> : null}. Bir yer boşalırsa sana davetiye e-postası gelir.</p>}
                {app.status === "rejected" && <p>Bu yıl kontenjana giremedin. İlgin için teşekkürler; gelecek yıl başvurursan önceliklendirilirsin.</p>}
                {app.status === "confirmed" && <p>Katılımın onaylandı. Hesabını davetiye e-postasındaki aktivasyon bağlantısıyla etkinleştirmeyi unutma.</p>}
                {app.status === "declined" && <p>{app.respondedAt ? "Katılamayacağını bildirdin; yerini sıradaki arkadaşına verdik." : "Katılım onayı süresi içinde gelmediği için davetin düştü."}</p>}
              </HudCard>
              {app.status === "accepted" && app.confirmDeadline && (
                <HudCard active title="Davetiye" badge={<span className="badge badge--neon">KABUL</span>}>
                  <div className="invite">
                    {app.confirmDeadline > new Date() ? (
                      <>
                        <Dino pose="jump" size={112} label="Zıplayan Dino" />
                        <p>Tebrikler {app.fullName.split(" ")[0]}! {app.eventName} kadrosundasın. Yerini korumak için katılımını onayla.</p>
                        <p className="invite__deadline">Son onay: {shortDate(app.confirmDeadline)} · {app.confirmDeadline.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" })}</p>
                        <div className="invite__actions">
                          <ActionForm action={respondAction} hidden={{ k: k ?? "", answer: "yes" }} replaceOnSuccess className="inline-form"><SubmitButton pendingText="Kaydediliyor…">Katılıyorum</SubmitButton></ActionForm>
                          <ActionForm action={respondAction} hidden={{ k: k ?? "", answer: "no" }} replaceOnSuccess className="decision__reject">
                            <CheckField name="confirm" label="Katılamayacağımı ve yerimin yedeğe verileceğini anlıyorum" />
                            <SubmitButton variant="secondary" pendingText="Kaydediliyor…">Katılamıyorum</SubmitButton>
                          </ActionForm>
                        </div>
                      </>
                    ) : <Alert tone="info">Onay süresi doldu. Yerin sıradaki yedeğe verilecek.</Alert>}
                  </div>
                </HudCard>
              )}
            </>
          )}
        </div>
      </main>
    </>
  );
}
