import type { Metadata } from "next";
import Link from "next/link";
import { finalizeGameAction, saveGameInfoAction, saveVersionAction, unfinalizeGameAction } from "@/app/actions/games";
import { TopBar } from "@/components/TopBar";
import { Countdown } from "@/components/ui/Countdown";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, Alert, Field, FileField, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { BUILD_LABEL, formatBytes, GAME_STATUS_BADGE, GAME_STATUS_LABEL, slotName } from "@/lib/games";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { getTeamGame } from "@/server/services/games";
import { myTeam } from "@/server/services/teams";
import { teamFeedback } from "@/server/services/jury";

export const metadata: Metadata = { title: "Oyun kaydı" };
export const dynamic = "force-dynamic";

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
                    <TextAreaField name="description" label="Kısa açıklama" required={false} maxLength={2000} defaultValue={g.game?.description ?? ""} help="Nasıl oynanır, kontroller, temayı nasıl yorumladınız." />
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
