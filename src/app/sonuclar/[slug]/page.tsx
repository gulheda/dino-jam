import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { RefreshAt } from "@/components/jury/RefreshAt";
import { Trophy } from "@/components/jury/Trophy";
import { Countdown } from "@/components/ui/Countdown";
import { Dino } from "@/components/ui/Dino";
import { HudCard } from "@/components/ui/HudCard";
import { AWARD_KIND_LABEL } from "@/lib/jury";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { getPublicResults } from "@/server/services/jury";

export const metadata: Metadata = { title: "Sonuçlar" };
export const dynamic = "force-dynamic";

const GameLink = ({ g }: { g: { gameId: string; title: string; published: boolean } }) =>
  g.published ? <Link href={`/oyunlar/${g.gameId}`}>{g.title}</Link> : <>{g.title}</>;

/** SCR-16: sonuçlar. Açıklanmadan önce sunucu yalnızca zamanı bilir; HTML'e puan girmez. */
export default async function ResultsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = await orNotFound(getPublicResults(await getDb(), slug));
  const podium = r.revealed ? [2, 1, 3].map((place) => ({ place, games: r.ranking.filter((x) => x.place === place) })) : [];
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner apply__inner--wide results">
          <p className="eyebrow">SCR-16 · {r.event.name}</p>
          <h1 className="auth__title">SONUÇLAR</h1>
          {!r.revealed ? (
            <div className="checkin">
              <Dino pose="look" size={168} label="Sonuçları bekleyen Dino" />
              {r.event.resultsRevealAt ? (
                <>
                  <Countdown target={r.event.resultsRevealAt.toISOString()} serverNow={r.serverNow.toISOString()} label="SONUÇLAR AÇIKLANIYOR" />
                  <RefreshAt target={r.event.resultsRevealAt.toISOString()} serverNow={r.serverNow.toISOString()} />
                </>
              ) : <p>Jüri değerlendiriyor. Açıklama zamanı yakında duyurulacak.</p>}
              <Link className="pixel-btn pixel-btn--secondary" href="/oyunlar">Oyunları oyna</Link>
            </div>
          ) : r.ranking.length === 0 ? (
            <div className="checkin"><Dino pose="look" size={112} label="Etrafa bakan Dino" /><p>Bu etkinlikte değerlendirilen oyun yok.</p></div>
          ) : (
            <>
              <ol className="podium" aria-label="Kürsü">
                {podium.map(({ place, games }) => (
                  <li key={place} className={`podium__step podium__step--${place}`}>
                    {place === 1 && games.length > 0 && <div className="podium__hero" aria-hidden="true"><Dino pose="jump" size={112} label="" /><Trophy size={44} /></div>}
                    <div className="podium__names">
                      <span className="sr-only">{place}. sıra: </span>
                      {games.length ? games.map((g) => <p key={g.gameId}><strong><GameLink g={g} /></strong><br /><small>{g.teamName} · {g.total?.toFixed(1)}</small></p>) : <p className="field__help">—</p>}
                    </div>
                    <div className="podium__block chamfer" aria-hidden="true">{place}</div>
                  </li>
                ))}
              </ol>

              {r.awards.length > 0 && (
                <ul className="award-grid">
                  {r.awards.map((a) => (
                    <li key={a.name}>
                      <HudCard active title={a.name} badge={<span className="badge badge--cyan">{AWARD_KIND_LABEL[a.kind]}</span>}>
                        <div className="award-card"><Trophy size={28} />
                          <div>{a.winners.length ? a.winners.map((w) => <p key={w.gameId}><strong><GameLink g={w} /></strong> · {w.teamName}</p>) : <p>—</p>}</div>
                        </div>
                      </HudCard>
                    </li>
                  ))}
                </ul>
              )}

              <h2 className="section-title">Tam sıralama</h2>
              <div className="table-wrap" tabIndex={0} role="region" aria-label="Tam sıralama">
                <table className="table">
                  <thead><tr><th scope="col">Sıra</th><th scope="col">Oyun</th><th scope="col">Takım</th><th scope="col">Jüri puanı</th>{r.criteria.map((c) => <th key={c.name} scope="col">{c.name}</th>)}<th scope="col">Halk oyu</th></tr></thead>
                  <tbody>
                    {r.ranking.map((g) => (
                      <tr key={g.gameId}>
                        <td>{g.place ?? "—"}</td><td><GameLink g={g} /></td><td>{g.teamName}</td><td><strong>{g.total?.toFixed(2) ?? "—"}</strong></td>
                        {r.criteria.map((c) => <td key={c.name}>{g.total === null ? "—" : g.averages[c.name]?.toFixed(1)}</td>)}
                        <td>{g.votes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </main>
    </>
  );
}
