import type { Metadata } from "next";
import Link from "next/link";
import { addGameMediaAction, finalizeGameAction, removeGameMediaAction, saveGameInfoAction, saveVersionAction, unfinalizeGameAction } from "@/app/actions/games";
import { gameMediaUrl } from "@/components/games/GameDetails";
import { TopBar } from "@/components/TopBar";
import { Countdown } from "@/components/ui/Countdown";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, Alert, Field, FieldError, FileField, SelectField, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { BUILD_LABEL, formatBytes, GAME_STATUS_BADGE, GAME_STATUS_LABEL, slotName } from "@/lib/games";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { getTeamGame } from "@/server/services/games";
import { GAME_ROLE_MAX, MAX_SCREENSHOTS } from "@/server/services/games.schema";
import { myTeam } from "@/server/services/teams";
import { teamFeedback } from "@/server/services/jury";

export const metadata: Metadata = { title: "Oyun kaydı" };
export const dynamic = "force-dynamic";

const MEDIA_KIND_LABEL = { cover: "Kapak", screenshot: "Ekran görüntüsü", trailer: "Video" } as const;

const fmt = (d: Date) => d.toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" });

/** SCR-13: oyun teslimi ve sürüm geçmişi ("SAVE GAME" slotları). Son tarih sunucuda denetlenir (AT-13). */
export default async function GameSubmitPage() {
  const s = await requireUser("/takim/oyun");
  const db = await getDb();
  const role = s.roles.find((r) => r.role === "participant" && r.eventId === s.session.activeEventId) ?? s.roles.find((r) => r.role === "participant");
  const team = role?.eventId ? await myTeam(db, s.actor, role.eventId) : null;
  const now = new Date();
  const g = team ? await orNotFound(getTeamGame(db, s.actor, team.id, now)) : null;
  // Jüri geri bildirimi sonuçlarla açılır; önce 403 döner, burada sessizce gizlenir.
  const feedback = team ? await teamFeedback(db, s.actor, team.id, now).catch(() => null) : null;

  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner apply__inner--wide game-submit">
          <p className="eyebrow">SCR-13 · Oyun teslimi</p>
          {!g ? (
            <div className="checkin">
              <Dino pose="look" size={168} label="Etrafa bakan Dino" />
              <h1 className="auth__title">OYUN KAYDI</h1>
              <p>Oyun teslimi takımlar için açılır. Bir takıma katıldığında buradan sürüm kaydedebilirsin.</p>
              <Link className="pixel-btn pixel-btn--secondary" href="/panel">Panele dön</Link>
            </div>
          ) : (
            <>
              <h1 className="auth__title">OYUN KAYDI</h1>
              <p className="field__help">{g.team.name} · {g.team.eventName} · <Link href="/takim">Takım üssü</Link>{g.game && <> · <Link href={`/oyunlar/${g.game.id}`}>Oyun sayfası</Link></>}</p>

              {g.locked ? (
                <Alert tone="info">Jam bitti; teslim kilitlendi. Kaydedilen slotlar aşağıda salt okunur.</Alert>
              ) : g.deadline ? (
                <Countdown target={g.deadline.toISOString()} serverNow={g.serverNow.toISOString()} label="TESLİME KALAN" />
              ) : null}

              <div className="payouts__grid">
                <HudCard active title="Oyun" badge={<span className={`badge ${GAME_STATUS_BADGE[g.game?.status ?? "draft"]}`}>{GAME_STATUS_LABEL[g.game?.status ?? "draft"]}</span>}>
                  <ActionForm action={saveGameInfoAction} hidden={{ teamId: g.team.id }} disabled={g.locked || g.game?.status === "published"}>
                    <Field name="title" label="Oyun adı" maxLength={80} defaultValue={g.game?.title ?? g.team.name} autoComplete="off" />
                    <TextAreaField name="description" label="Kısa açıklama" required={false} maxLength={2000} defaultValue={g.game?.description ?? ""} help="Oyunun fikri ve temayı nasıl yorumladınız." />
                    <div className="form-row">
                      <Field name="genre" label="Tür" required={false} maxLength={40} defaultValue={g.game?.genre ?? ""} help="Ör. Platform, bulmaca" autoComplete="off" />
                      <Field name="engine" label="Oyun motoru" required={false} maxLength={40} defaultValue={g.game?.engine ?? ""} help="Ör. Unity, Godot, Phaser" autoComplete="off" />
                    </div>
                    <Field name="technologies" label="Kullanılan teknolojiler" required={false} maxLength={300} defaultValue={g.game?.technologies ?? ""} help="Dil, kütüphane, çizim ve ses araçları" autoComplete="off" />
                    <TextAreaField name="howToPlay" label="Oynanış talimatları" required={false} maxLength={2000} defaultValue={g.game?.howToPlay ?? ""} help="Kontroller ve amaç. Oyun sayfasında ayrı kutuda görünür." />
                    <Field name="sourceUrl" label="Kaynak kodu / GitHub" type="url" inputMode="url" required={false} maxLength={300} defaultValue={g.game?.sourceUrl ?? ""} help="Yalnızca https." />
                    <Field name="trailerUrl" label="Tanıtım videosu bağlantısı" type="url" inputMode="url" required={false} maxLength={300} defaultValue={g.game?.trailerUrl ?? ""} help="YouTube vb. Dosya olarak yüklemek için aşağıdaki Görseller kartını kullan." />
                    <fieldset className="credits-form">
                      <legend>Üyelerin görevleri</legend>
                      {g.members.map((m) => (
                        <Field key={m.userId} name={`role:${m.userId}`} label={m.fullName} required={false} maxLength={GAME_ROLE_MAX} defaultValue={m.gameRole ?? ""} help="Ör. Programlama, seviye tasarımı" autoComplete="off" />
                      ))}
                      <FieldError name="roles" />
                    </fieldset>
                    <SubmitButton pendingText="Kaydediliyor…" variant="secondary">Bilgiyi kaydet</SubmitButton>
                  </ActionForm>
                  {g.game?.status === "submitted" && !g.locked && (
                    <ActionForm action={unfinalizeGameAction} hidden={{ teamId: g.team.id }}>
                      <p className="field__help">Kesinleşen sürüm organizatörün onayını bekliyor. Değişiklik yapacaksanız önce geri alın.</p>
                      <SubmitButton pendingText="Geri alınıyor…" variant="danger">Kesinleştirmeyi geri al</SubmitButton>
                    </ActionForm>
                  )}
                </HudCard>

                {!g.locked && g.game?.status !== "submitted" && g.game?.status !== "published" && (
                  <HudCard title="Yeni slot">
                    <ActionForm action={saveVersionAction} hidden={{ teamId: g.team.id }}>
                      <FileField name="file" label="Oyun paketi" accept=".html,.htm,.zip,text/html,application/zip" required={false}
                        help="Tek .html ya da kökünde index.html olan .zip (en çok 50 MB). Unity WebGL, Godot, Phaser çıktıları olur." />
                      <Field name="externalUrl" label="ya da bağlantı" type="url" inputMode="url" required={false} help="itch.io, GitHub sürümü vb. Yalnızca https." />
                      <Field name="notes" label="Sürüm notu" required={false} maxLength={500} autoComplete="off" />
                      <SubmitButton pendingText="Kaydediliyor…">SAVE GAME</SubmitButton>
                    </ActionForm>
                  </HudCard>
                )}
              </div>

              <HudCard title="Görseller ve video" badge={<span className="badge badge--cyan">{g.media.filter((m) => m.kind === "screenshot").length}/{MAX_SCREENSHOTS}</span>}>
                {g.media.length === 0 ? (
                  <p>Henüz görsel yok. Bir kapak ve birkaç ekran görüntüsü oyununuzu listede öne çıkarır.</p>
                ) : (
                  <ul className="game-media-admin">
                    {g.media.map((m) => (
                      <li key={m.id} className="game-media-admin__item">
                        {m.kind === "trailer"
                          ? <video className="game-media-admin__thumb" src={gameMediaUrl(m.id)} preload="metadata" muted aria-label="Tanıtım videosu" />
                          : <img className="game-media-admin__thumb" src={gameMediaUrl(m.id)} alt={m.kind === "cover" ? "Kapak" : "Ekran görüntüsü"} loading="lazy" />}
                        <span className="game-media-admin__kind">{MEDIA_KIND_LABEL[m.kind]} · {formatBytes(m.sizeBytes)}</span>
                        {!g.locked && g.game?.status !== "published" && (
                          <ActionForm action={removeGameMediaAction} hidden={{ teamId: g.team.id, mediaId: m.id }} className="inline-form">
                            <SubmitButton pendingText="…" variant="danger">Kaldır</SubmitButton>
                          </ActionForm>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {!g.game ? (
                  <p className="field__help">Görsel eklemek için önce oyun bilgisini kaydet.</p>
                ) : !g.locked && g.game.status !== "published" && (
                  <ActionForm action={addGameMediaAction} hidden={{ teamId: g.team.id }}>
                    <SelectField name="kind" label="Tür" defaultValue="screenshot" options={[["cover", "Kapak (yenisi eskisinin yerine geçer)"], ["screenshot", "Ekran görüntüsü"], ["trailer", "Tanıtım videosu (MP4/MOV, tek)"]]} />
                    <FileField name="file" label="Dosya" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,.jpg,.jpeg,.png,.webp,.gif,.mp4,.mov"
                      help="Görsel en çok 10 MB, video en çok 50 MB. Konum ve cihaz bilgisi yüklemede silinir." />
                    <SubmitButton pendingText="Yükleniyor…" variant="secondary">Ekle</SubmitButton>
                  </ActionForm>
                )}
              </HudCard>

              {feedback && (
                <HudCard active title="Jüri geri bildirimi" badge={<span className="badge badge--neon">{feedback.length}</span>}>
                  {feedback.length === 0 ? <p>Jüri yazılı geri bildirim bırakmadı.</p> : (
                    <ul className="devlog">{feedback.map((f, i) => <li key={i}><p className="devlog__body">{f}</p></li>)}</ul>
                  )}
                  <p className="field__help">Geri bildirimler isimsizdir.</p>
                </HudCard>
              )}
              <h2 className="section-title">Slotlar</h2>
              {g.versions.length === 0 ? (
                <div className="checkin">
                  <Dino pose="look" size={112} label="Etrafa bakan Dino" />
                  <p>Henüz slot yok. İlk build&apos;inizi erkenden kaydedin; son dakika sürprizi olmasın.</p>
                </div>
              ) : (
                <ol className="slots">
                  {g.versions.map((v) => {
                    const final = g.game?.finalVersionId === v.id;
                    return (
                      <li key={v.id} className={`slot${final ? " slot--final" : ""}`}>
                        <div className="slot__head">
                          <strong className="slot__name">{slotName(v.number)}</strong>
                          {final && <span className="badge badge--neon">FINAL</span>}
                        </div>
                        <p className="slot__meta">{BUILD_LABEL[v.kind]}{v.kind !== "link" && ` · ${formatBytes(v.totalBytes)}`} · {fmt(v.createdAt)}{v.createdByName && ` · ${v.createdByName}`}</p>
                        {v.notes && <p className="slot__notes">{v.notes}</p>}
                        <div className="slot__actions">
                          {v.kind === "link"
                            ? <a className="pixel-btn pixel-btn--secondary" href={v.externalUrl!} target="_blank" rel="noopener noreferrer">Aç ↗</a>
                            : g.game && <Link className="pixel-btn pixel-btn--secondary" href={`/oyunlar/${g.game.id}?surum=${v.number}`}>Oyna</Link>}
                          {!g.locked && g.game?.status === "draft" && (
                            <ActionForm action={finalizeGameAction} hidden={{ teamId: g.team.id, versionId: v.id }} className="inline-form">
                              <SubmitButton pendingText="…">Bunu kesinleştir</SubmitButton>
                            </ActionForm>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </>
          )}
        </div>
      </main>
    </>
  );
}
