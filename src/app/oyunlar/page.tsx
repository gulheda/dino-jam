import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { HudCard } from "@/components/ui/HudCard";
import { getDb } from "@/server/db/client";
import { listPublishedGames } from "@/server/services/jury";

export const metadata: Metadata = { title: "Oyunlar" };
export const dynamic = "force-dynamic";

/** Yayındaki jam oyunları; halkın favorisi oylamasına giriş. */
export default async function GamesPage() {
  const list = await listPublishedGames(await getDb());
  const events = [...new Map(list.map((g) => [g.eventId, g])).values()];
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner apply__inner--wide">
          <p className="eyebrow">Vitrin · Oyunlar</p>
          <h1 className="auth__title">OYUNLAR</h1>
          {list.length === 0 ? (
            <div className="checkin">
              <Dino pose="look" size={168} label="Etrafa bakan Dino" />
              <p>Henüz yayınlanmış oyun yok. Jam bitip oyunlar onaylanınca burada oynanabilecek.</p>
              <Link className="pixel-btn pixel-btn--secondary" href="/">Ana sayfa</Link>
            </div>
          ) : events.map((ev) => (
            <section key={ev.eventId} className="games-section" aria-labelledby={`ev-${ev.eventId}`}>
              <h2 id={`ev-${ev.eventId}`} className="section-title">{ev.eventName}</h2>
              {ev.votingOpen && <p className="vote-banner">HALKIN FAVORİSİ OYLAMASI AÇIK · Oyna, beğendiğine oy ver (kişi başı tek oy).</p>}
              {ev.resultsRevealed && <p><Link className="pixel-btn pixel-btn--secondary" href={`/sonuclar/${ev.eventSlug}`}>Sonuçlar</Link></p>}
              <ul className="game-grid">
                {list.filter((g) => g.eventId === ev.eventId).map((g) => (
                  <li key={g.gameId}>
                    <HudCard title={g.title}>
                      {g.coverId && <img className="game-grid__cover" src={`/api/oyun-medya/${g.coverId}`} alt="" loading="lazy" />}
                      <p>{g.teamName}{g.genre && ` · ${g.genre}`}</p>
                      {g.description && <p className="game-grid__desc">{g.description}</p>}
                      <Link className="pixel-btn pixel-btn--primary" href={`/oyunlar/${g.gameId}`}>Oyna</Link>
                    </HudCard>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>
    </>
  );
}
