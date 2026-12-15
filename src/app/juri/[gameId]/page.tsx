import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { GameDetails, gameMediaUrl } from "@/components/games/GameDetails";
import { GamePlayer } from "@/components/games/GamePlayer";
import { JuryScoreForm } from "@/components/jury/JuryScoreForm";
import { Alert } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { playEnv, playUrl } from "@/server/play";
import { getJuryDesk } from "@/server/services/jury";

export const metadata: Metadata = { title: "Puanlama" };
export const dynamic = "force-dynamic";

/** SCR-15: oyunu oyna, puanla. Jüri yalnızca kendi puanını görür (AT-14). */
export default async function JuryDeskPage({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = await params;
  const s = await requireUser(`/juri/${gameId}`);
  const d = await orNotFound(getJuryDesk(await getDb(), s.actor, gameId));
  const v = d.version;
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner apply__inner--wide jury-desk">
          <p className="eyebrow">SCR-15 · <Link href="/juri">Jüri masası</Link></p>
          <div className="game-page__head">
            <h1 className="auth__title">{d.game.title.toLocaleUpperCase("tr-TR")}</h1>
            {d.mine && <span className={`badge ${d.mine.status === "submitted" ? "badge--neon" : "badge--cyan"}`}>{d.mine.status === "submitted" ? "GÖNDERİLDİ" : "TASLAK"}</span>}
          </div>
          <p className="field__help">{d.game.teamName}{v && ` · SLOT ${String(v.number).padStart(2, "0")} (kesin sürüm)`}</p>
          {d.details.cover && <img className="game-cover" src={gameMediaUrl(d.details.cover.id)} alt={`${d.game.title} kapak görseli`} />}
          {!v ? <Alert tone="info">Bu oyunun kesin sürümü yok.</Alert>
            : v.kind === "link" ? <p><a className="pixel-btn pixel-btn--secondary" href={v.externalUrl!} target="_blank" rel="noopener noreferrer">Oyunu aç ↗</a></p>
            : <GamePlayer title={d.game.title} src={playUrl(playEnv(), v.playKey, v.entryPath!)} />}
          <div className="payouts__grid">
            <HudCard active={!d.locked} title="Puanın">
              {d.locked && <Alert tone="info">Sonuçlar açıklandı; puanın kilitlendi.</Alert>}
              {!d.judgeable && <Alert tone="info">Takım kesinleştirmeyi geri aldı; yeniden kesinleşince puanlayabilirsin.</Alert>}
              <JuryScoreForm gameId={d.game.id} criteria={d.criteria} initial={d.mine?.scores ?? null} feedback={d.mine?.feedback ?? ""} disabled={d.locked || !d.judgeable} />
            </HudCard>
            {d.game.description && <HudCard title="Takımın notu"><p className="game-page__desc">{d.game.description}</p></HudCard>}
          </div>
          <GameDetails d={d.details} title={d.game.title} />
        </div>
      </main>
    </>
  );
}
