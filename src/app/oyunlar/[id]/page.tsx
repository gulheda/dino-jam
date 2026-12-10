import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { GamePlayer } from "@/components/games/GamePlayer";
import { HudCard } from "@/components/ui/HudCard";
import { slotName } from "@/lib/games";
import { currentSession } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { playEnv, playUrl } from "@/server/play";
import { getGamePage } from "@/server/services/games";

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
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner apply__inner--wide game-page">
          <p className="eyebrow">SCR-14 · {g.eventName}</p>
          <div className="game-page__head">
            <h1 className="auth__title">{g.title.toUpperCase()}</h1>
            {g.preview && <span className="badge badge--brick">ÖNİZLEME{v ? ` · ${slotName(v.number)}` : ""} · yayında değil</span>}
          </div>
          <p className="field__help">{g.teamName}{g.owner && <> · <Link href="/takim/oyun">Oyun kaydı</Link></>}</p>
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
          {g.description && (
            <HudCard title="Oyun hakkında">
              <p className="game-page__desc">{g.description}</p>
            </HudCard>
          )}
        </div>
      </main>
    </>
  );
}
