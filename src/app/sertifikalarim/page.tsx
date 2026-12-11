import type { Metadata } from "next";
import Link from "next/link";
import { CopyLink } from "@/components/certificates/CopyLink";
import { DiplomaDino } from "@/components/certificates/DiplomaDino";
import { PanelBar } from "@/components/auth/PanelBar";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { HudCard } from "@/components/ui/HudCard";
import { CERTIFICATE_KIND_LABEL, verifyPath } from "@/lib/certificates";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { myCertificates } from "@/server/services/certificates";

export const metadata: Metadata = { title: "Sertifikalarım" };
export const dynamic = "force-dynamic";

const longDate = (d: Date) => d.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Istanbul" });

/** SCR-18b: kişinin tüm etkinliklerdeki belgeleri; iptal edilenler soluk ve indirilemez. */
export default async function MyCertificatesPage() {
  const s = await requireUser("/sertifikalarim");
  const list = await myCertificates(await getDb(), s.actor);
  const groups = [...new Map(list.map((c) => [c.eventName, list.filter((x) => x.eventName === c.eventName)])).entries()];
  const valid = list.filter((c) => !c.revokedAt).length;
  return (
    <>
      <TopBar />
      <main id="icerik" className="panel">
        <PanelBar s={s} />
        <div className="container panel__body">
          <p className="eyebrow">SCR-18 · Oyuncu</p>
          <div className="admin-head">
            <h1 className="section-title">Sertifikalarım</h1>
            {valid > 0 && <span className="badge badge--neon">{valid} GEÇERLİ</span>}
          </div>
          {list.length === 0 ? (
            <div className="checkin">
              <Dino pose="look" size={168} label="Etrafa bakan Dino" />
              <p>Henüz sertifikan yok. Etkinlik bitip koşulları (devam oranı ve oyun teslimi) sağladığında belgen burada belirir.</p>
              <Link className="pixel-btn pixel-btn--secondary" href="/panel">Panele dön</Link>
            </div>
          ) : groups.map(([eventName, items]) => (
            <section key={eventName} aria-label={eventName} className="cert-group">
              <h2 className="section-title">{eventName}</h2>
              <ul className="cert-grid">
                {items.map((c) => (
                  <li key={c.id}>
                    <HudCard active={!c.revokedAt} className={`cert-card${c.revokedAt ? " cert-card--revoked" : ""}`} title={c.title}
                      badge={c.revokedAt ? <span className="badge badge--maroon">İPTAL</span> : <span className="badge badge--neon">GEÇERLİ</span>}>
                      <p className="cert-card__kind">{CERTIFICATE_KIND_LABEL[c.kind]}{c.detail && ` · ${c.detail}`}</p>
                      <dl className="kv">
                        <div><dt>Tarih</dt><dd>{longDate(c.issuedAt)}</dd></div>
                        <div><dt>Belge no</dt><dd className="font-mono">{c.code}</dd></div>
                        {c.revokedAt && <div><dt>İptal</dt><dd>{longDate(c.revokedAt)}</dd></div>}
                      </dl>
                      {c.revokedAt ? (
                        <p className="cert-result__warn">Bu belge iptal edildi; doğrulamada geçersiz görünür. Bir yanlışlık olduğunu düşünüyorsan organizatöre yaz.</p>
                      ) : (
                        <div className="admin-grid__actions">
                          <a className="pixel-btn pixel-btn--primary" href={`${verifyPath(c.code)}/pdf`} download>PDF indir</a>
                          <Link className="pixel-btn pixel-btn--secondary" href={verifyPath(c.code)}>Doğrulama sayfası</Link>
                          <CopyLink path={verifyPath(c.code)} />
                        </div>
                      )}
                    </HudCard>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {list.length > 0 && <div className="cert-foot"><DiplomaDino size={112} /><p>Belgeni paylaşırken doğrulama bağlantısını ver; isteyen numarayla geçerliliğini kontrol eder.</p></div>}
        </div>
      </main>
    </>
  );
}
