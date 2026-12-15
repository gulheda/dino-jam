import type { Metadata } from "next";
import Link from "next/link";
import { addMaterialAction, answerQuestionAction, askQuestionAction, deleteMaterialAction, rateSessionAction } from "@/app/actions/training";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, Field, FileField, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { MATERIAL_ACCEPT, materialLabel } from "@/lib/material";
import { STATE_LABEL, dayKey, fmtBytes, hhmm } from "@/lib/training";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { getSessionDetail } from "@/server/services/training";

export const metadata: Metadata = { title: "Eğitim" };
export const dynamic = "force-dynamic";

/** SCR-08: eğitim detayı: envanter (materyal), soru-cevap, değerlendirme. */
export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser(`/egitim/${id}`);
  const d = await orNotFound(getSessionDetail(await getDb(), s.actor, id));
  const x = d.session;
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner apply__inner--wide session-page">
          <p className="eyebrow">SCR-08 · <Link href="/egitim">Görev listesi</Link></p>
          <div className="game-page__head">
            <h1 className="auth__title">{x.title.toLocaleUpperCase("tr-TR")}</h1>
            <span className={`badge ${STATE_LABEL[d.state][1]}`}>{STATE_LABEL[d.state][0]}</span>
          </div>
          <p className="field__help">{dayKey(x.startsAt)} · {hhmm(x.startsAt)}–{hhmm(x.endsAt)}{x.location && ` · ${x.location}`} · {d.instructors.length ? d.instructors.map((i) => i.fullName).join(", ") : "Eğitmen atanmadı"}</p>
          {x.description && <p className="game-page__desc">{x.description}</p>}

          <h2 className="section-title">Envanter</h2>
          {d.materials.length === 0 ? (
            <div className="checkin"><Dino pose="look" size={112} label="Etrafa bakan Dino" /><p>Envanter boş. {d.canManage ? "İlk materyali aşağıdan ekle." : "Eğitmen materyal ekleyince burada görünecek."}</p></div>
          ) : (
            <ul className="inventory">
              {d.materials.map((m) => (
                <li key={m.id} className="inventory__slot">
                  <span className="inventory__icon" aria-hidden="true">{materialLabel(m.contentType, m.kind)}</span>
                  {m.kind === "file"
                    ? <a href={`/api/materyal/${m.id}`} download className="inventory__name">{m.title}</a>
                    : <a href={m.url!} target="_blank" rel="noopener noreferrer" className="inventory__name">{m.title} <span className="sr-only">(yeni sekmede açılır)</span></a>}
                  <small className="field__help">{m.kind === "file" ? fmtBytes(m.sizeBytes) : new URL(m.url!).hostname}</small>
                  {d.canManage && (
                    <ActionForm action={deleteMaterialAction} hidden={{ sessionId: x.id, materialId: m.id }} className="inline-form">
                      <SubmitButton variant="danger" pendingText="…">Sil</SubmitButton>
                    </ActionForm>
                  )}
                </li>
              ))}
            </ul>
          )}
          {d.canManage && (
            <HudCard title="Envantere ekle">
              <ActionForm action={addMaterialAction} hidden={{ sessionId: x.id }}>
                <Field name="title" label="Materyal adı" maxLength={120} autoComplete="off" />
                <FileField name="file" label="Dosya" accept={MATERIAL_ACCEPT} required={false} help="PDF, PPTX, ZIP, PNG ya da JPG; en çok 25 MB." />
                <Field name="url" label="ya da bağlantı" type="url" inputMode="url" required={false} help="Yalnızca https." />
                <SubmitButton pendingText="Yükleniyor…">Envantere ekle</SubmitButton>
              </ActionForm>
            </HudCard>
          )}

          <div className="payouts__grid">
            <HudCard title="Soru-cevap" badge={<span className="badge badge--cyan">{d.questions.length}</span>}>
              {d.questions.length === 0 ? <p>Henüz soru yok.</p> : (
                <ul className="qa">
                  {d.questions.map((q) => (
                    <li key={q.id}>
                      <p className="qa__q"><strong>{q.askedBy ?? "Silinmiş kullanıcı"}{q.mine && " (sen)"}:</strong> {q.body}</p>
                      {q.answer ? <p className="qa__a">↳ {q.answer}</p> : d.canManage ? (
                        <ActionForm action={answerQuestionAction} hidden={{ sessionId: x.id, questionId: q.id }}>
                          <TextAreaField name="answer" label="Yanıt" maxLength={2000} />
                          <SubmitButton variant="secondary" pendingText="…">Yanıtla</SubmitButton>
                        </ActionForm>
                      ) : <p className="field__help">Yanıt bekleniyor.</p>}
                    </li>
                  ))}
                </ul>
              )}
              {d.canAsk && (
                <ActionForm action={askQuestionAction} hidden={{ sessionId: x.id }}>
                  <TextAreaField name="body" label="Sorun" minLength={5} maxLength={1000} />
                  <SubmitButton pendingText="Gönderiliyor…">Sor</SubmitButton>
                </ActionForm>
              )}
            </HudCard>

            <HudCard title="Değerlendirme" active={d.canRate && !d.myRating}>
              {d.feedback ? (
                <>
                  <p className="rating-summary" aria-label={`Ortalama ${d.feedback.average} / 5, ${d.feedback.count} değerlendirme`}>
                    <strong>{d.feedback.count ? d.feedback.average.toFixed(1) : "—"}</strong> / 5 · {d.feedback.count} değerlendirme
                  </p>
                  {d.feedback.comments.length > 0 && <ul className="devlog">{d.feedback.comments.map((c, i) => <li key={i}><p className="devlog__body">{c}</p></li>)}</ul>}
                  <p className="field__help">Değerlendirmeler isimsizdir.</p>
                </>
              ) : null}
              {d.canAsk && (d.canRate ? (
                <ActionForm action={rateSessionAction} hidden={{ sessionId: x.id }}>
                  <fieldset className="hearts">
                    <legend className="field__label">Puanın</legend>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <label key={n} className="hearts__opt">
                        <input type="radio" name="rating" value={n} defaultChecked={d.myRating?.rating === n} required />
                        <span aria-hidden="true">♥</span><span className="sr-only">{n} / 5</span>
                      </label>
                    ))}
                  </fieldset>
                  <TextAreaField name="comment" label="Yorum" required={false} maxLength={1000} defaultValue={d.myRating?.comment ?? ""} help="Eğitmen yorumunu adın olmadan görür." />
                  <SubmitButton pendingText="Kaydediliyor…">{d.myRating ? "Güncelle" : "Değerlendir"}</SubmitButton>
                </ActionForm>
              ) : <p>Değerlendirme oturum başlayınca açılır.</p>)}
            </HudCard>
          </div>
        </div>
      </main>
    </>
  );
}
