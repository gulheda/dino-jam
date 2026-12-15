import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { GameDetails, gameMediaUrl } from "@/components/games/GameDetails";
import { GamePlayer } from "@/components/games/GamePlayer";
import { HudCard } from "@/components/ui/HudCard";
import { slotName } from "@/lib/games";
import { currentSession } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { playEnv, playUrl } from "@/server/play";
import { getGamePage } from "@/server/services/games";
import { voteState } from "@/server/services/jury";
import { castVoteAction } from "@/app/actions/jury";
import { ActionForm, SubmitButton } from "@/components/ui/Form";

export const metadata: Metadata = { title: "Oyun" };
export const dynamic = "force-dynamic";

/** SCR-14: oyun sayfası. HTML5 oyun ayrı origin'den, sandbox'lı iframe'de çalışır (FR-12.3, AT-23). */
export default async function GamePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ surum?: string }> }) {
  const [{ id }, { surum }] = await Promise.all([params, searchParams]);
  const s = await currentSession();
  const db = await getDb();
  const n = Number(surum);
  const g = await orNotFound(getGamePage(db, s?.actor ?? null, id, Number.isInteger(n) && n > 0 ? { versionNumber: n } : {}));
  const v = g.version;
  const vote = await voteState(db, s?.actor ?? null, { gameId: g.id, eventId: g.eventId, teamId: g.teamId, status: g.status });
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner apply__inner--wide game-page">
          <p className="eyebrow">SCR-14 · {g.eventName}</p>
          <div className="game-page__head">
            <h1 className="auth__title">{g.title.toLocaleUpperCase("tr-TR")}</h1>
            {g.preview && <span className="badge badge--brick">ÖNİZLEME{v ? ` · ${slotName(v.number)}` : ""} · yayında değil</span>}
          </div>
          <p className="field__help">{g.teamName}{g.genre && ` · ${g.genre}`}{g.owner && <> · <Link href="/takim/oyun">Oyun kaydı</Link></>}</p>
          {g.cover && <img className="game-cover" src={gameMediaUrl(g.cover.id)} alt={`${g.title} kapak görseli`} />}
          {!v ? (
            <HudCard title="Oyun"><p>Bu oyunun henüz kayıtlı bir sürümü yok.</p></HudCard>
          ) : v.kind === "link" ? (
            <HudCard active title="Oyun">
              <p>Bu oyun dış bir sayfada yayınlanıyor.</p>
              <a className="pixel-btn pixel-btn--primary" href={v.externalUrl!} target="_blank" rel="noopener noreferrer">Oyunu aç ↗</a>
            </HudCard>
          ) : (
            <GamePlayer title={g.title} src={playUrl(playEnv(), v.playKey, v.entryPath!)} />
          )}
          {(vote.open || vote.mine === g.id || vote.revealed) && (
            <HudCard title="Halkın favorisi" active={vote.open && !vote.mine}>
              {vote.mine === g.id ? <p>Bu oyuna oy verdin ✓</p>
                : vote.mine ? <p>Bu etkinlikte oyunu başka bir oyuna verdin. Her kişinin tek oyu var.</p>
                : !vote.open ? <p>Oylama kapandı.</p>
                : vote.ownTeam ? <p>Kendi takımının oyununa oy veremezsin.</p>
                : !s ? <p><Link href={`/giris?next=${encodeURIComponent(`/oyunlar/${g.id}`)}`}>Giriş yap</Link>, sonra oy ver. Her kişinin tek oyu var.</p>
                : (
                  <ActionForm action={castVoteAction} hidden={{ gameId: g.id }} replaceOnSuccess>
                    <p className="field__help">Her kişinin bu etkinlikte tek oyu var; verdikten sonra değiştirilemez.</p>
                    <SubmitButton pendingText="Kaydediliyor…">Bu oyuna oy ver</SubmitButton>
                  </ActionForm>
                )}
              {vote.revealed && <p><Link href={`/sonuclar/${vote.eventSlug}`}>Sonuçları gör</Link></p>}
            </HudCard>
          )}
          {g.description && (
            <HudCard title="Oyun hakkında">
              <p className="game-page__desc">{g.description}</p>
            </HudCard>
          )}
          <GameDetails d={g} title={g.title} />
        </div>
      </main>
    </>
  );
}
