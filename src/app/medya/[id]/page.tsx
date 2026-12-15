import type { Metadata } from "next";
import Link from "next/link";
import { commentAction, deleteMediaAction, hideCommentAction, reportAction, setVisibilityAction, toggleLikeAction, untagMeAction } from "@/app/actions/media";
import { MediaThumb } from "@/components/media/MediaThumb";
import { TopBar } from "@/components/TopBar";
import { ActionForm, Alert, SelectField, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { currentSession } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { mediaDetail } from "@/server/services/media";
import { VISIBILITY_LABEL } from "@/server/services/media.schema";

export const metadata: Metadata = { title: "Paylaşım" };
export const dynamic = "force-dynamic";

const when = (d: Date) => d.toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" });
const STATUS: Record<string, string> = { pending: "Organizatör onayı bekleniyor; şimdilik yalnızca sen görüyorsun.", rejected: "Bu paylaşım duvara alınmadı.", hidden: "Bu paylaşım gizlendi." };

export default async function MediaDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await currentSession();
  const d = await orNotFound(mediaDetail(await getDb(), s?.actor ?? null, id));
  const m = d.item;
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner apply__inner--wide">
          <p className="eyebrow"><Link href="/medya">Medya duvarı</Link> / {d.event.name}</p>
          {STATUS[m.status] && <Alert tone="info">{STATUS[m.status]}{d.reason ? ` Gerekçe: ${d.reason}` : ""}</Alert>}
          <div className="media-detail">
            <figure className="media-detail__figure">
              <MediaThumb id={m.id} kind={m.kind} caption={m.caption} controls />
              {m.caption && <figcaption>{m.caption}</figcaption>}
            </figure>
            <div className="media-detail__side">
              <HudCard title="Paylaşım" badge={<span className="badge badge--cyan">♥ {m.likes}</span>}>
                <p className="archive__meta">{when(m.createdAt)}{m.album ? ` · Albüm: ${m.album}` : ""} · {VISIBILITY_LABEL[m.visibility]}</p>
                {m.teams.length > 0 && (
                  <p className="media-detail__tags" aria-label="Etiketli takımlar">{m.teams.map((t) => <Link key={t.id} className="chip" href={`/medya?takim=${t.id}`}>⚑ {t.name}</Link>)}</p>
                )}
                {m.people.length > 0 && (
                  <p className="media-detail__tags" aria-label="Etiketli kişiler">{m.people.map((p) => <span key={p.userId} className="chip chip--static">@ {p.name}</span>)}</p>
                )}
                {m.people.some((p) => p.me) && (
                  <ActionForm action={untagMeAction} hidden={{ mediaId: m.id }} className="media-detail__like">
                    <SubmitButton variant="secondary" pendingText="…">Etiketimi kaldır</SubmitButton>
                  </ActionForm>
                )}
                {m.tags.length > 0 && (
                  <p className="media-detail__tags">{m.tags.map((t) => <Link key={t} className="chip" href={`/medya?etiket=${encodeURIComponent(t)}`}>#{t}</Link>)}</p>
                )}
                {d.canInteract && (
                  <ActionForm action={toggleLikeAction} hidden={{ mediaId: m.id }} className="media-detail__like">
                    <SubmitButton variant={m.liked ? "secondary" : "primary"} pendingText="…">{m.liked ? "♥ Beğeniyi geri al" : "♡ Beğen"}</SubmitButton>
                  </ActionForm>
                )}
                {d.canSetVisibility && (
                  <ActionForm action={setVisibilityAction} hidden={{ mediaId: m.id }} className="form media-detail__visibility">
                    <SelectField name="visibility" label="Kim görsün?" defaultValue={m.visibility} options={[["public", VISIBILITY_LABEL.public], ["event", VISIBILITY_LABEL.event]]}
                      help="Etkinliğe özel paylaşım canlı duvarda ve arşivde görünmez." />
                    <SubmitButton variant="secondary" pendingText="Kaydediliyor…">Görünürlüğü kaydet</SubmitButton>
                  </ActionForm>
                )}
                {(m.mine || d.canModerate) && (
                  <ActionForm action={deleteMediaAction} hidden={{ mediaId: m.id }} className="media-detail__like">
                    <SubmitButton variant="danger" pendingText="Kaldırılıyor…">{m.mine ? "Paylaşımımı kaldır" : "Paylaşımı kaldır"}</SubmitButton>
                  </ActionForm>
                )}
              </HudCard>

              <HudCard title={`Yorumlar (${d.comments.filter((c) => !c.hidden).length})`}>
                {!s ? (
                  <p><Link href={`/giris?next=/medya/${m.id}`}>Giriş yap</Link>, yorumları gör.</p>
                ) : d.comments.length === 0 ? (
                  <p className="archive__meta">Henüz yorum yok.</p>
                ) : (
                  <ul className="media-comments">
                    {d.comments.map((c) => (
                      <li key={c.id} className={c.hidden ? "is-hidden" : undefined}>
                        <p className="media-comments__who">{c.author} · {when(c.createdAt)}{c.hidden ? " · GİZLİ" : ""}</p>
                        <p>{c.body}</p>
                        {(d.canModerate || (c.mine && !c.hidden)) && (
                          <ActionForm action={hideCommentAction} hidden={{ mediaId: m.id, commentId: c.id, hidden: c.hidden ? "false" : "true" }} className="media-comments__act">
                            <SubmitButton variant="secondary" pendingText="…">{c.hidden ? "Göster" : c.mine && !d.canModerate ? "Yorumumu sil" : "Gizle"}</SubmitButton>
                          </ActionForm>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {d.canInteract && (
                  <ActionForm action={commentAction} hidden={{ mediaId: m.id }}>
                    <TextAreaField name="body" label="Yorum yaz" maxLength={500} />
                    <SubmitButton pendingText="Gönderiliyor…">Gönder</SubmitButton>
                  </ActionForm>
                )}
              </HudCard>

              {d.canInteract && !m.mine && (
                <details className="media-report">
                  <summary>Uygunsuz mu? Şikâyet et</summary>
                  {d.reported ? <p className="archive__meta">Şikâyetin alındı; moderatör inceleyecek.</p> : (
                    <ActionForm action={reportAction} hidden={{ mediaId: m.id }} replaceOnSuccess>
                      <TextAreaField name="reason" label="Neden?" maxLength={300} help="Birkaç kişi şikâyet ederse paylaşım incelenene kadar gizlenir." />
                      <SubmitButton variant="danger" pendingText="Gönderiliyor…">Şikâyet et</SubmitButton>
                    </ActionForm>
                  )}
                </details>
              )}
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
