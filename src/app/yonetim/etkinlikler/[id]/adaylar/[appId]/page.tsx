import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { saveReviewAction } from "@/app/actions/review";
import { ReviewScores } from "@/components/admin/ReviewScores";
import { ActionForm, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { shortDate } from "@/lib/format";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { getApplicationForm } from "@/server/services/application";
import { getCandidate, listCandidates } from "@/server/services/review";
import { APP_STATUS } from "../page";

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
              <div><dt>Başvuru</dt><dd>{shortDate(c.createdAt)}</dd></div>
              <div><dt>Öncelik</dt><dd>{c.bonus > 0 ? `+${c.bonus} (${[c.classPriority && "sınıf", c.previousRejection && "önceki yıl ret"].filter(Boolean).join(", ")})` : "—"}</dd></div>
            </dl>
            {c.transcriptFileId ? <a className="pixel-btn pixel-btn--secondary" href={`/api/dosyalar/${c.transcriptFileId}`}>Transkripti indir (PDF)</a> : <p className="field__help">Transkript yok.</p>}
          </HudCard>
          <HudCard title="Motivasyon"><p className="candidate__text">{c.motivation}</p></HudCard>
          {Object.keys(c.extra).length > 0 && (
            <HudCard title="Etkinliğe özel yanıtlar">
              <dl className="kv">{Object.entries(c.extra).map(([k, v]) => <div key={k}><dt>{label(k)}</dt><dd>{typeof v === "boolean" ? (v ? "Evet" : "Hayır") : v}</dd></div>)}</dl>
            </HudCard>
          )}
          <HudCard title="GitHub">
            {c.github ? (
              <dl className="kv">
                <div><dt>Profil</dt><dd><a href={`https://github.com/${c.github.login}`} rel="noopener noreferrer" target="_blank">{c.github.login}</a></dd></div>
                <div><dt>Repo / takipçi</dt><dd className="font-mono">{c.github.publicRepos} / {c.github.followers}</dd></div>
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
        </div>
      </div>
    </div>
  );
}
