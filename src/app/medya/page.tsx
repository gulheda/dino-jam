import type { Metadata } from "next";
import Link from "next/link";
import { uploadMediaAction } from "@/app/actions/media";
import { MediaThumb } from "@/components/media/MediaThumb";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, Alert, Field, FileField, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { currentSession } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { MEDIA_ACCEPT } from "@/server/files/media";
import { mediaWall, wallEvent } from "@/server/services/media";

export const metadata: Metadata = { title: "Medya duvarı" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { pending: "ONAY BEKLİYOR", rejected: "REDDEDİLDİ" };

type Q = { etkinlik?: string; album?: string; etiket?: string; silindi?: string };

/** SCR-17 Medya duvarı (FR-15.1): onaylı paylaşımlar herkese; paylaşım, beğeni ve yorum etkinlik üyelerine. */
export default async function MediaWallPage({ searchParams }: { searchParams: Promise<Q> }) {
  const q = await searchParams;
  const db = await getDb();
  const s = await currentSession();
  const actor = s?.actor ?? null;
  const ev = await orNotFound(wallEvent(db, actor, q.etkinlik));
  const album = q.album?.slice(0, 40) || null;
  const tag = q.etiket?.slice(0, 24) || null;
  const wall = await mediaWall(db, actor, ev.id, { album, tag });
  const base = (extra: Record<string, string | null>) => {
    const p = new URLSearchParams();
    if (q.etkinlik) p.set("etkinlik", q.etkinlik);
    for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
    const qs = p.toString();
    return qs ? `/medya?${qs}` : "/medya";
  };
  const filtered = !!(album || tag);
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner apply__inner--wide">
          <p className="eyebrow">SCR-17 · {ev.name}</p>
          <div className="media__head">
            <h1 className="auth__title">MEDYA DUVARI</h1>
            <Link className="pixel-btn pixel-btn--secondary" href={`/medya/canli${q.etkinlik ? `?etkinlik=${encodeURIComponent(q.etkinlik)}` : ""}`}>Canlı duvar</Link>
          </div>
          <p className="archive__lead">Kamptan kareler. Her paylaşım organizatör onayından sonra duvara çıkar; konum ve cihaz bilgisi yüklenirken silinir.</p>
          {q.silindi && <Alert tone="ok">Paylaşımın kaldırıldı.</Alert>}

          {wall.canPost && ev.status === "published" ? (
            <HudCard title="Paylaş" className="media__upload">
              <ActionForm action={uploadMediaAction} hidden={{ eventId: ev.id }} className="form media__form">
                <FileField name="file" label="Fotoğraf ya da video" accept={MEDIA_ACCEPT} help="JPG, PNG, WebP, GIF (en çok 10 MB) ya da MP4/MOV (en çok 50 MB)." />
                <TextAreaField name="caption" label="Açıklama" required={false} maxLength={280} />
                <Field name="album" label="Albüm" required={false} maxLength={40} list="media-albums" help="Örn. Açılış, Jam gecesi." />
                <datalist id="media-albums">{wall.albums.map((a) => <option key={a} value={a} />)}</datalist>
                <Field name="tags" label="Etiketler" required={false} maxLength={200} help="#jam #ekip gibi konu etiketleri; en çok 5. Kişi etiketlenmez." />
                <SubmitButton pendingText="Yükleniyor…">Paylaş</SubmitButton>
              </ActionForm>
            </HudCard>
          ) : !s ? (
            <Alert tone="info">Paylaşmak, beğenmek ve yorum yapmak için <Link href="/giris?next=/medya">giriş yap</Link>.</Alert>
          ) : null}

          {(wall.albums.length > 0 || wall.tags.length > 0) && (
            <nav className="archive__years" aria-label="Albüm ve etiketle süz">
              <Link className="chip" href={base({})} aria-current={!filtered ? "page" : undefined}>Tümü</Link>
              {wall.albums.map((a) => <Link key={`a-${a}`} className="chip" href={base({ album: a })} aria-current={album === a ? "page" : undefined}>▣ {a}</Link>)}
              {wall.tags.map((t) => <Link key={`t-${t}`} className="chip" href={base({ etiket: t })} aria-current={tag === t ? "page" : undefined}>#{t}</Link>)}
            </nav>
          )}

          {wall.items.length === 0 ? (
            <div className="checkin">
              <Dino pose="look" size={168} label="Etrafa bakan Dino" />
              <p>{filtered ? "Bu süzgeçte paylaşım yok." : "Duvar henüz boş. İlk kareyi paylaşan sen ol."}</p>
              {filtered && <Link className="pixel-btn pixel-btn--secondary" href={base({})}>Tümünü göster</Link>}
            </div>
          ) : (
            <ul className="media-grid" aria-label="Paylaşımlar">
              {wall.items.map((m) => (
                <li key={m.id} className="media-tile">
                  <Link href={`/medya/${m.id}`} className="media-tile__link">
                    <MediaThumb id={m.id} kind={m.kind} caption={m.caption} />
                    {m.kind === "video" && <span className="media-tile__play" aria-hidden>▶</span>}
                    {STATUS[m.status] && <span className={`badge ${m.status === "rejected" ? "badge--brick" : "badge--muted"} media-tile__status`}>{STATUS[m.status]}</span>}
                    <span className="media-tile__foot">
                      <span className="media-tile__caption">{m.caption || (m.kind === "video" ? "Video" : "Fotoğraf")}</span>
                      <span className="media-tile__meta"><span aria-label={`${m.likes} beğeni`}>♥ {m.likes}</span> <span aria-label={`${m.comments} yorum`}>✎ {m.comments}</span></span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </>
  );
}
