import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { decideAction, verifyStudentAction } from "@/app/actions/admission";
import { saveReviewAction } from "@/app/actions/review";
import { ReviewScores } from "@/components/admin/ReviewScores";
import { ActionForm, CheckField, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { APP_STATUS } from "@/lib/application-status";
import { shortDate } from "@/lib/format";
import { can } from "@/server/auth/can";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { getApplicationForm } from "@/server/services/application";
import { getCandidate, listCandidates } from "@/server/services/review";
import { checkTranscript } from "@/server/services/transcript";
import { getStore } from "@/server/storage";
import { CATEGORY_LABEL, formatGpa } from "@/server/services/application.schema";

export const metadata: Metadata = { title: "Aday kartı" };
export const dynamic = "force-dynamic";

const fmt = (n: number | null) => (n === null ? "—" : n.toString().replace(".", ","));

export default async function CandidatePage({ params }: { params: Promise<{ id: string; appId: string }> }) {
  const { id, appId } = await params;
  const s = await requireUser(`/yonetim/etkinlikler/${id}/adaylar/${appId}`);
  const db = await getDb();
  if (!/^[0-9a-f-]{36}$/i.test(appId)) notFound();
  const c = await orNotFound(getCandidate(db, s.actor, appId));
  if (c.eventId !== id) notFound();
  const order = (await listCandidates(db, s.actor, id)).map((x) => x.id);
  const pos = order.indexOf(c.id);
  const [prev, next] = [order[pos - 1], order[pos + 1]];
  const fields = await getApplicationForm(db).then((f) => (f.event.id === id ? f.fields : []), () => []);
  const label = (k: string) => fields.find((f) => f.key === k)?.label ?? k;
  const [b, l] = APP_STATUS[c.status] ?? ["pending", c.status];
  const tc = c.transcriptFileId ? await checkTranscript(db, getStore(), s.actor, c.id).catch(() => null) : null;
  const ok = (v: boolean, yes: string, no: string) => (v ? `✓ ${yes}` : `⚠ ${no}`);

  return (
    <div className="candidate">
      <nav className="candidate__nav" aria-label="Aday gezinme">
        <Link href={`/yonetim/etkinlikler/${id}/adaylar`}>← Sıralama</Link>
        <span>{pos + 1} / {order.length}</span>
        <span>{prev && <Link href={prev}>◀ Önceki</Link>} {next && <Link href={next}>Sonraki ▶</Link>}</span>
      </nav>
      <div className="candidate__grid">
        <div className="candidate__info">
          <HudCard title={c.fullName} badge={<StatusBadge status={b} label={l} />}>
            <dl className="kv">
              <div><dt>Öğrenci no</dt><dd className="font-mono">{c.studentNo}</dd></div>
              <div><dt>E-posta</dt><dd>{c.email}</dd></div>
              <div><dt>Telefon</dt><dd className="font-mono">{c.phone}</dd></div>
              <div><dt>Okul</dt><dd>{c.faculty} · {c.department} · {c.classYear}. sınıf</dd></div>
              <div><dt>AGNO</dt><dd className="font-mono">{formatGpa(c.gpaCenti)}{c.gpaPoints > 0 && <span className="field__help"> (+{fmt(c.gpaPoints)} puan)</span>}</dd></div>
              <div><dt>Kategori</dt><dd>{CATEGORY_LABEL[c.category]}</dd></div>
              <div><dt>Başvuru</dt><dd>{shortDate(c.createdAt)}{c.updatedAt && <span className="field__help"> · güncellendi {shortDate(c.updatedAt)}</span>}</dd></div>
              <div><dt>Bonus</dt><dd>{c.bonus > 0 ? `+${fmt(c.bonus)} (${[c.classPriority && "sınıf", c.previousRejection && "önceki yıl ret", c.gpaPoints > 0 && "AGNO", c.githubPoints > 0 && "GitHub"].filter(Boolean).join(", ")})` : "—"}</dd></div>
            </dl>
            {c.transcriptFileId ? <a className="pixel-btn pixel-btn--secondary" href={`/api/dosyalar/${c.transcriptFileId}`}>Transkripti indir (PDF)</a> : <p className="field__help">Transkript yok.</p>}
          </HudCard>
          <HudCard title="Doğrulama" badge={c.verified ? <span className="badge badge--neon">DOĞRULANDI</span> : <span className="badge badge--muted">EKSİK</span>}>
            <dl className="kv">
              <div><dt>E-posta</dt><dd>{c.emailVerifiedAt ? `Doğrulandı · ${shortDate(c.emailVerifiedAt)}` : "Aday takip bağlantısını henüz açmadı"}</dd></div>
              <div><dt>Öğrencilik</dt><dd>{c.studentVerifiedAt ? `Transkriptten onaylandı · ${shortDate(c.studentVerifiedAt)}` : "Onay bekliyor"}</dd></div>
            </dl>
            {tc && (tc.hasText ? (
              <dl className="kv" aria-label="Otomatik transkript kontrolü">
                <div><dt>Transkriptte AGNO</dt><dd className="font-mono">{tc.gpaCenti === null ? "⚠ okunamadı" : ok(c.gpaCenti !== null && Math.abs(tc.gpaCenti - c.gpaCenti) <= 1, `${formatGpa(tc.gpaCenti)}, beyanla aynı`, `${formatGpa(tc.gpaCenti)}, beyan ${formatGpa(c.gpaCenti)}`)}</dd></div>
                <div><dt>Okul</dt><dd>{ok(tc.isBaun, "Balıkesir Üniversitesi yazıyor", "Balıkesir Üniversitesi ibaresi bulunamadı")}</dd></div>
                <div><dt>Öğrenci no</dt><dd>{ok(tc.studentNoFound, "transkriptte geçiyor", "transkriptte bulunamadı")}</dd></div>
              </dl>
            ) : <p className="field__help">⚠ Transkriptte okunabilir metin yok (taranmış olabilir); elle incele.</p>)}
            <p className="field__help">Otomatik kontrol yalnızca ipucudur. OBS bağlantısı yok: transkripti indirip BAÜN öğrencisi olduğunu ve not ortalamasını kontrol et. İkisi de doğrulanmadan aday kabul edilemez.</p>
            {c.canReview && ["submitted", "under_review", "waitlisted"].includes(c.status) && (c.studentVerifiedAt ? (
              <ActionForm action={verifyStudentAction} hidden={{ applicationId: c.id, eventId: id, verified: "0" }} className="inline-form"><SubmitButton variant="secondary" pendingText="…">Öğrencilik onayını kaldır</SubmitButton></ActionForm>
            ) : c.transcriptFileId && (
              <ActionForm action={verifyStudentAction} hidden={{ applicationId: c.id, eventId: id, verified: "1" }} className="decision__reject">
                <CheckField name="confirm" label="Transkripti inceledim; aday BAÜN öğrencisi ve not ortalaması transkriptle uyumlu" />
                <SubmitButton pendingText="…">Öğrenciliği onayla</SubmitButton>
              </ActionForm>
            ))}
          </HudCard>
          <HudCard title="Deneyim ve motivasyon">
            <dl className="kv">
              {c.portfolioUrl && <div><dt>Portfolyo</dt><dd><a href={c.portfolioUrl} rel="noopener noreferrer nofollow" target="_blank">{c.portfolioUrl}</a></dd></div>}
              <div><dt>Teknolojiler</dt><dd>{c.technologies || "—"}</dd></div>
            </dl>
            <h3 className="field__label">Önceki deneyim</h3><p className="candidate__text">{c.experience || "Belirtilmemiş."}</p>
            <h3 className="field__label">Motivasyon</h3><p className="candidate__text">{c.motivation || "Belirtilmemiş."}</p>
          </HudCard>
          {Object.keys(c.extra).length > 0 && (
            <HudCard title="Etkinliğe özel yanıtlar">
              <dl className="kv">{Object.entries(c.extra).map(([k, v]) => <div key={k}><dt>{label(k)}</dt><dd>{typeof v === "boolean" ? (v ? "Evet" : "Hayır") : v}</dd></div>)}</dl>
            </HudCard>
          )}
          <HudCard title="GitHub">
            {c.github ? (
              <dl className="kv">
                <div><dt>Profil</dt><dd><a href={`https://github.com/${c.github.login}`} rel="noopener noreferrer" target="_blank">{c.github.login}</a></dd></div>
                <div><dt>Açık repo</dt><dd className="font-mono">{c.github.publicRepos}</dd></div>
                <div><dt>Son 1 yıl katkı</dt><dd className="font-mono">{c.github.contributionsLastYear ?? "okunamadı"}{c.github.activeDaysLastYear != null && ` · ${c.github.activeDaysLastYear} aktif gün`}</dd></div>
                <div><dt>Otomatik puan</dt><dd className="font-mono">+{fmt(c.githubPoints)}</dd></div>
                {c.github.accountCreatedAt && <div><dt>Hesap açılışı</dt><dd>{shortDate(c.github.accountCreatedAt)}</dd></div>}
                {c.github.topLanguages.length > 0 && <div><dt>Diller</dt><dd>{c.github.topLanguages.join(", ")}</dd></div>}
              </dl>
            ) : <p className="field__help">{c.githubState === "none" ? "GitHub bağlantısı verilmemiş." : "GitHub verisi henüz alınamadı. Değerlendirme bundan etkilenmez."}</p>}
          </HudCard>
        </div>
        <div className="candidate__review">
          <HudCard active title="Senin puanın" badge={<span className="badge badge--muted">{c.reviewCount} DEĞERLENDİRME</span>}>
            <p className="field__help">Diğer değerlendiricilerin puanlarını görmezsin; ortalama: <strong className="font-mono">{fmt(c.score)}</strong> · toplam (bonuslu): <strong className="font-mono">{fmt(c.total)}</strong></p>
            {c.canReview ? (
              <ActionForm action={saveReviewAction} hidden={{ applicationId: c.id, eventId: id }}>
                <ReviewScores criteria={c.criteria} initial={c.myReview?.scores ?? null} />
                <TextAreaField name="note" label="Not" required={false} maxLength={1000} defaultValue={c.myReview?.note ?? ""} help="Yalnızca organizasyon ekibi görür." />
                <SubmitButton pendingText="Kaydediliyor…">{c.myReview ? "Puanımı güncelle" : "Puanı kaydet"}</SubmitButton>
              </ActionForm>
            ) : <p className="field__help">Bu etkinlikte puan verme yetkin yok (yalnızca organizatörler puanlar).</p>}
          </HudCard>
          {can(s.actor, "application.decide", { eventId: id }) && (
            <HudCard title="Karar">
              {["submitted", "under_review", "waitlisted"].includes(c.status) ? (
                <div className="decision">
                  <p className="field__help">Kabul hesap açar ve davetiye gönderir; kontenjan ya da kategori kontenjanı doluysa kabul edilemez.{c.status === "waitlisted" && " Aday şu an yedek listesinde."} Sıralamayı toplu uygulamak için Kabul sekmesini kullan; burada verilen her karar gerekçesiyle denetim kaydına yazılır.</p>
                  {/* key: doğrulama değişince eski karar hatası ekranda kalmasın. */}
                  <ActionForm key={`${c.emailVerifiedAt?.getTime() ?? 0}-${c.studentVerifiedAt?.getTime() ?? 0}`} action={decideAction} hidden={{ applicationId: c.id, eventId: id }} className="form">
                    <TextAreaField name="reason" label="Gerekçe" maxLength={500} help="En az 5 karakter. Ör. sıralama dışı seçimin nedeni." />
                    <CheckField name="confirm" required={false} label="Ret kararını onaylıyorum (yalnızca Reddet için gerekli)" />
                    <div className="decision__row">
                      <SubmitButton name="decision" value="accept" pendingText="…">Kabul et</SubmitButton>
                      {c.status !== "waitlisted" && <SubmitButton name="decision" value="waitlist" variant="secondary" pendingText="…">Yedeğe al</SubmitButton>}
                      <SubmitButton name="decision" value="reject" variant="danger" pendingText="…">Reddet</SubmitButton>
                    </div>
                  </ActionForm>
                </div>
              ) : <p className="field__help">Karar verildi: <strong>{l}</strong>. Davet ve e-posta durumu <Link href={`/yonetim/etkinlikler/${id}/kabul`}>Kabul</Link> sekmesinde.</p>}
            </HudCard>
          )}
        </div>
      </div>
    </div>
  );
}
