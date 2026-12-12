import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { HudCard } from "@/components/ui/HudCard";
import { themeStyle } from "@/lib/theme";
import { getDb } from "@/server/db/client";
import { listArchive } from "@/server/services/archive";

export const metadata: Metadata = { title: "Arşiv" };
export const dynamic = "force-dynamic";

/** SCR-19: arşiv listesi. Her kart kendi etkinliğinin tema sürümüyle boyanır; yıl filtresi ?yil= ile. */
export default async function ArchivePage({ searchParams }: { searchParams: Promise<{ yil?: string }> }) {
  const { yil } = await searchParams;
  const year = yil && /^\d{4}$/.test(yil) ? Number(yil) : undefined;
  const { years, events } = await listArchive(await getDb(), { year });
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner apply__inner--wide">
          <p className="eyebrow">SCR-19 · Vitrin</p>
          <h1 className="auth__title">ARŞİV KAPISI</h1>
          <p className="archive__lead">Kayıtlı oyunlar: her yıl kendi temasıyla saklanır.</p>
          {years.length > 1 && (
            <nav className="archive__years" aria-label="Yıla göre süz">
              <Link className="chip" href="/arsiv" aria-current={year === undefined ? "page" : undefined}>Tümü</Link>
              {years.map((y) => <Link key={y} className="chip" href={`/arsiv?yil=${y}`} aria-current={year === y ? "page" : undefined}>{y}</Link>)}
            </nav>
          )}
          {events.length === 0 ? (
            <div className="checkin">
              <Dino pose="look" size={168} label="Etrafa bakan Dino" />
              <p>{year ? `${year} yılında arşivlenmiş etkinlik yok.` : "Henüz arşivlenmiş etkinlik yok. İlk jam bitince kaydı burada olacak."}</p>
              <Link className="pixel-btn pixel-btn--secondary" href={year ? "/arsiv" : "/"}>{year ? "Tüm yıllar" : "Ana sayfa"}</Link>
            </div>
          ) : (
            <ul className="archive__grid">
              {events.map((e) => (
                <li key={e.slug} style={themeStyle(e.tokens)}>
                  <HudCard active title={e.name} badge={<span className="badge badge--cyan">{e.year}</span>}>
                    {e.tagline && <p>{e.tagline}</p>}
                    <p className="archive__meta">{e.teams} takım · {e.games} oyun</p>
                    <Link className="pixel-btn pixel-btn--primary" href={`/arsiv/${e.slug}`}>Kaydı aç</Link>
                  </HudCard>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </>
  );
}
