import type { Metadata } from "next";
import Link from "next/link";
import { MediaThumb } from "@/components/media/MediaThumb";
import { TopBar } from "@/components/TopBar";
import { Trophy } from "@/components/jury/Trophy";
import { Dino } from "@/components/ui/Dino";
import { HudCard } from "@/components/ui/HudCard";
import { AWARD_KIND_LABEL } from "@/lib/jury";
import { shortDate } from "@/lib/format";
import { themeStyle } from "@/lib/theme";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { getArchivedEvent } from "@/server/services/archive";
import { StaffList } from "@/components/event/StaffList";
import { SPONSOR_TIERS } from "@/lib/budget";

export const metadata: Metadata = { title: "Arşiv" };
export const dynamic = "force-dynamic";

const GameLink = ({ g }: { g: { gameId: string; title: string; published: boolean } }) =>
  g.published ? <Link href={`/oyunlar/${g.gameId}`}>{g.title}</Link> : <>{g.title}</>;

/** SCR-19: arşiv etkinlik sayfası. Sayfa etkinliğin kendi tema sürümüyle boyanır (AT-20); kişisel veri yok. */
export default async function ArchivedEventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const a = await orNotFound(getArchivedEvent(await getDb(), slug));
  const stats = [
    ["Başvuru", a.stats.applications], ["Katılımcı", a.stats.participants], ["Takım", a.stats.teams],
    ["Teslim edilen oyun", a.stats.games], ["Halk oyu", a.stats.votes], ["Eğitim oturumu", a.stats.sessions],
  ] as const;
  // Kaydı tutulmamış (sıfır) sayılar gösterilmez; takım ve oyun sayısı her zaman görünür.
  const shown = stats.filter(([label, n]) => n > 0 || label === "Takım" || label === "Teslim edilen oyun");
  const podium = a.results ? [2, 1, 3].map((place) => ({ place, games: a.results!.podium.filter((p) => p.place === place) })) : [];
  return (
    <div className="archive-page" style={themeStyle(a.tokens)}>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner apply__inner--wide results">
          <p className="eyebrow"><Link href="/arsiv">Arşiv</Link> · {a.event.year}</p>
          <h1 className="auth__title">{a.event.name}</h1>
          {a.event.tagline && <p className="archive__lead">{a.event.tagline}</p>}
          {(a.event.location || a.event.theme) && (
            <dl className="kv archive__facts">
              {a.event.location && <div><dt>Konum</dt><dd>{a.event.location}</dd></div>}
              {a.event.theme && <div><dt>Yarışma teması</dt><dd><strong>{a.event.theme}</strong></dd></div>}
            </dl>
          )}

          <section aria-labelledby="ar-stats">
            <h2 id="ar-stats" className="sr-only">İstatistikler</h2>
            <dl className="archive__stats">
              {shown.map(([label, n]) => (
                <div key={label} className="hud-card chamfer"><dt>{label}</dt><dd>{n}</dd></div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="ar-hof">
            <h2 id="ar-hof" className="section-title">Hall of Fame</h2>
            {!a.results || a.results.podium.length === 0 ? (
              <div className="checkin">
                <Dino pose="look" size={112} label="Etrafa bakan Dino" />
                <p>Bu etkinlikte sonuç açıklanmadı.</p>
              </div>
            ) : (
              <>
                <ol className="podium" aria-label="Kürsü">
                  {podium.map(({ place, games }) => (
                    <li key={place} className={`podium__step podium__step--${place}`}>
                      {place === 1 && games.length > 0 && <div className="podium__hero" aria-hidden="true"><Dino pose="jump" size={112} label="" /><Trophy size={44} /></div>}
                      <div className="podium__names">
                        <span className="sr-only">{place}. sıra: </span>
                        {games.length ? games.map((g) => <p key={g.gameId}><strong><GameLink g={g} /></strong><br /><small>{g.teamName}{g.total !== null ? ` · ${g.total.toFixed(1)}` : ""}</small></p>) : <p className="field__help">—</p>}
                      </div>
                      <div className="podium__block chamfer" aria-hidden="true">{place}</div>
                    </li>
                  ))}
                </ol>
                {a.results.awards.length > 0 && (
                  <ul className="award-grid">
                    {a.results.awards.map((w) => (
                      <li key={w.name}>
                        <HudCard active title={w.name} badge={<span className="badge badge--cyan">{AWARD_KIND_LABEL[w.kind as keyof typeof AWARD_KIND_LABEL]}</span>}>
                          <div className="award-card"><Trophy size={28} />
                            <div>{w.winners.length ? w.winners.map((g) => <p key={g.gameId}><strong><GameLink g={g} /></strong> · {g.teamName}</p>) : <p>—</p>}</div>
                          </div>
                        </HudCard>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="archive__more"><Link className="pixel-btn pixel-btn--secondary" href={`/sonuclar/${a.event.slug}`}>Tam sıralama</Link></p>
              </>
            )}
          </section>

          <section aria-labelledby="ar-games">
            <h2 id="ar-games" className="section-title">Kayıtlı oyunlar</h2>
            {a.games.length === 0 ? (
              <div className="checkin"><Dino pose="look" size={112} label="Etrafa bakan Dino" /><p>Bu etkinlikten yayımlanmış oyun yok.</p></div>
            ) : (
              <ul className="game-grid">
                {a.games.map((g) => (
                  <li key={g.gameId}>
                    <HudCard title={g.title}>
                      <p>{g.teamName}</p>
                      {g.description && <p className="game-grid__desc">{g.description}</p>}
                      <Link className="pixel-btn pixel-btn--primary" href={`/oyunlar/${g.gameId}`}>Oyna</Link>
                    </HudCard>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {a.media.length > 0 && (
            <section aria-labelledby="ar-media">
              <h2 id="ar-media" className="section-title">Kamptan kareler</h2>
              <ul className="media-grid">
                {a.media.map((m) => (
                  <li key={m.id} className="media-tile">
                    <Link href={`/medya/${m.id}`} className="media-tile__link">
                      <MediaThumb id={m.id} kind={m.kind} caption={m.caption} />
                      {m.kind === "video" && <span className="media-tile__play" aria-hidden>▶</span>}
                      {m.caption && <span className="media-tile__foot"><span className="media-tile__caption">{m.caption}</span></span>}
                    </Link>
                  </li>
                ))}
              </ul>
              <p><Link className="pixel-btn pixel-btn--secondary" href={`/medya?etkinlik=${a.event.slug}`}>Medya duvarı</Link></p>
            </section>
          )}

          {a.program.length > 0 && (
            <section aria-labelledby="ar-program">
              <h2 id="ar-program" className="section-title">Eğitim programı</h2>
              <ol className="archive__program">
                {a.program.map((t) => <li key={t.title + t.startsAt.toISOString()}><span className="font-mono">{shortDate(t.startsAt)}</span> {t.title}</li>)}
              </ol>
            </section>
          )}

          {a.staff.length > 0 && (
            <section aria-labelledby="ar-staff">
              <h2 id="ar-staff" className="section-title">Ekip</h2>
              <StaffList staff={a.staff} />
            </section>
          )}

          {a.sponsors.length > 0 && (
            <section aria-labelledby="ar-sponsors">
              <h2 id="ar-sponsors" className="section-title">Sponsorlar</h2>
              <ul className="sponsors__list">
                {a.sponsors.map((sp) => (
                  <li key={sp.id} className={`sponsors__item sponsors__item--${sp.tier}`}>
                    <span className="sponsors__tier">{SPONSOR_TIERS[sp.tier]}</span>
                    <span className="sponsors__name">{sp.name}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {a.stages.length > 0 && (
            <section aria-labelledby="ar-worlds">
              <h2 id="ar-worlds" className="section-title">7 dünya</h2>
              <ol className="archive__worlds">
                {a.stages.map((s) => (
                  <li key={s.code} className="hud-card chamfer hud-card--done">
                    <span className="world__code">DÜNYA {s.code}</span>
                    <p className="world__title">{s.title}</p>
                    <p className="world__dates">{shortDate(s.startsAt)} – {shortDate(s.endsAt)}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
