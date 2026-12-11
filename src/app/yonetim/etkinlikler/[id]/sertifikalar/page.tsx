import type { Metadata } from "next";
import Link from "next/link";
import { issueCertificateAction, issueEligibleAction, revokeCertificateAction } from "@/app/actions/certificates";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, Alert, Field, SelectField, SubmitButton } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { CERTIFICATE_KIND_LABEL, verifyPath } from "@/lib/certificates";
import { ROLE_LABEL } from "@/lib/format";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { listCertificatesAdmin } from "@/server/services/certificates";

export const metadata: Metadata = { title: "Sertifikalar" };
export const dynamic = "force-dynamic";

const fmt = (d: Date | null) => (d ? d.toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" }) : "—");
const KIND_OPTIONS: [string, string][] = [["participation", "Katılım sertifikası"], ["instructor", "Eğitmen teşekkür belgesi"], ["jury", "Jüri teşekkür belgesi"]];

/** SCR-18c: belge tanımlama ve iptal (FR-16.1, FR-16.2). */
export default async function CertificatesAdminPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kayit?: string }> }) {
  const [{ id }, q] = await Promise.all([params, searchParams]);
  const s = await requireUser(`/yonetim/etkinlikler/${id}/sertifikalar`);
  const data = await orNotFound(listCertificatesAdmin(await getDb(), s.actor, id));
  const readOnly = data.event.status === "archived";
  const people = [...new Map(data.people.map((p) => [p.userId, { ...p, roles: data.people.filter((x) => x.userId === p.userId).map((x) => ROLE_LABEL[x.role] ?? x.role) }])).values()];
  const pendingByKind = (Object.keys(CERTIFICATE_KIND_LABEL) as (keyof typeof CERTIFICATE_KIND_LABEL)[])
    .map((k) => [k, data.pending.filter((p) => p.kind === k).length] as const).filter(([, n]) => n > 0)
    .map(([k, n]) => `${n} ${CERTIFICATE_KIND_LABEL[k].toLocaleLowerCase("tr")}`);
  return (
    <div className="teams">
      {q.kayit && <Alert tone="ok">{q.kayit}</Alert>}
      <div className="payouts__grid">
        <HudCard title="Belge durumu" active={data.summary.pending > 0 && !readOnly}>
          <dl className="kv">
            <div><dt>Geçerli</dt><dd className="font-mono">{data.summary.valid}</dd></div>
            <div><dt>İptal</dt><dd className="font-mono">{data.summary.revoked}</dd></div>
            <div><dt>Bekleyen</dt><dd className="font-mono">{data.summary.pending}{pendingByKind.length > 0 && <small className="field__help"> ({pendingByKind.join(", ")})</small>}</dd></div>
          </dl>
          {!readOnly && (
            <ActionForm action={issueEligibleAction} hidden={{ eventId: id }} className="inline-form">
              {data.summary.pending > 0
                ? <SubmitButton pendingText="Tanımlanıyor…">Koşulu sağlayanlara tanımla ({data.summary.pending})</SubmitButton>
                : <p className="field__help">Bekleyen yok: koşulu sağlayan herkesin belgesi var.</p>}
            </ActionForm>
          )}
          <p className="field__help">
            {data.event.certificatesIssuedAt
              ? `Otomatik tanımlama ${fmt(data.event.certificatesIssuedAt)} tarihinde çalıştı; sonraki değişiklikler için düğmeyi kullan.`
              : "Sonuçlar açıklanınca koşulu sağlayanlara belge kendiliğinden bir kez tanımlanır."}
            {" "}İptal edilen belge toplu tanımlamada geri gelmez; gerekirse aşağıdan elle yeniden düzenle.
          </p>
        </HudCard>
        <HudCard title="Koşul ve imza">
          <dl className="kv">
            <div><dt>Asgari devam</dt><dd>%{data.rule.minAttendancePercent}</dd></div>
            <div><dt>Oyun teslimi</dt><dd>{data.rule.requireSubmission ? "Şart" : "Şart değil"}</dd></div>
            <div><dt>Ödül belgesi</dt><dd>Sonuçlar açıklanınca kazanan takımın her üyesine</dd></div>
            <div><dt>Teşekkür</dt><dd>Oturumu biten eğitmenler, puan gönderen jüri</dd></div>
            <div><dt>İmza</dt><dd>{data.rule.signerName}, {data.rule.signerTitle}</dd></div>
          </dl>
          <Link className="pixel-btn pixel-btn--secondary" href={`/yonetim/etkinlikler/${id}/ayarlar?sekme=sertifika`}>Yapılandırma merkezi ↗</Link>
        </HudCard>
      </div>

      {!readOnly && (
        <HudCard title="Elle tanımla / yeniden düzenle">
          {people.length === 0 ? <p>Etkinlikte belge alabilecek kimse yok (katılımcı, eğitmen ya da jüri).</p> : (
            <ActionForm action={issueCertificateAction} hidden={{ eventId: id }} className="form form--row">
              <SelectField name="userId" label="Kişi" options={people.map((p) => [p.userId, `${p.fullName} · ${p.roles.join(", ")}`])} />
              <SelectField name="kind" label="Belge türü" options={KIND_OPTIONS} help="Koşul aranmaz; kişinin etkinlikteki rolü uymalı. Ödül belgesi yalnızca sonuçlardan gelir." />
              <div className="form__actions"><SubmitButton variant="secondary" pendingText="Tanımlanıyor…">Belge tanımla</SubmitButton></div>
            </ActionForm>
          )}
        </HudCard>
      )}

      <HudCard title="Belgeler" badge={<span className="badge badge--cyan">{data.rows.length}</span>}>
        {data.rows.length === 0 ? (
          <div className="checkin"><Dino pose="look" size={112} label="Etrafa bakan Dino" /><p>Henüz belge tanımlanmadı.{data.summary.pending > 0 ? " Yukarıdaki düğmeyle koşulu sağlayanlara tanımla." : ""}</p></div>
        ) : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Belgeler">
            <table className="table">
              <thead><tr><th scope="col">Kişi</th><th scope="col">Belge</th><th scope="col">Numara</th><th scope="col">Durum</th><th scope="col"><span className="sr-only">İşlem</span></th></tr></thead>
              <tbody>
                {data.rows.map((c) => (
                  <tr key={c.id} className={c.revokedAt ? "cert-row--revoked" : undefined}>
                    <td><strong>{c.holderName}</strong></td>
                    <td>{c.title}<br /><small className="field__help">{CERTIFICATE_KIND_LABEL[c.kind]}{c.detail && ` · ${c.detail}`}</small></td>
                    <td><Link className="font-mono" href={verifyPath(c.code)}>{c.code}</Link><br /><small className="field__help">{fmt(c.issuedAt)}{c.issuedBy ? "" : " · otomatik"}</small></td>
                    <td>
                      {c.revokedAt ? <span className="badge badge--maroon">İPTAL</span> : <span className="badge badge--neon">GEÇERLİ</span>}
                      {c.revokedAt && <><br /><small className="field__help">{fmt(c.revokedAt)} · {c.revokeReason}</small></>}
                    </td>
                    <td>
                      {!c.revokedAt && !readOnly && (
                        <details className="cert-revoke">
                          <summary className="pixel-btn pixel-btn--danger">İptal et<span className="sr-only">: {c.holderName}, {c.code}</span></summary>
                          <ActionForm action={revokeCertificateAction} hidden={{ eventId: id, id: c.id }}>
                            <Field name="reason" label="Gerekçe" maxLength={300} help="Yalnızca organizatörler görür; doğrulama sayfasında gösterilmez." />
                            <SubmitButton variant="danger" pendingText="İptal ediliyor…">Belgeyi iptal et</SubmitButton>
                          </ActionForm>
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </HudCard>
    </div>
  );
}
