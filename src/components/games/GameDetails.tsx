import { HudCard } from "@/components/ui/HudCard";

type Media = { id: string; contentType: string };
export type GameDetailsData = {
  genre: string | null; engine: string | null; technologies: string | null; howToPlay: string;
  sourceUrl: string | null; trailerUrl: string | null;
  screenshots: Media[]; trailer: Media | null;
  credits: { name: string; role: string | null }[];
};

export const gameMediaUrl = (id: string) => `/api/oyun-medya/${id}`;

/** Oyun kaydı ayrıntıları (ödev 12): tür, motor, teknolojiler, oynanış, bağlantılar, video, ekran görüntüleri, ekip görevleri. */
export function GameDetails({ d, title }: { d: GameDetailsData; title: string }) {
  const facts = ([["Tür", d.genre], ["Motor", d.engine], ["Teknolojiler", d.technologies]] as const).filter(([, v]) => v);
  const hasLinks = d.sourceUrl || d.trailerUrl;
  return (
    <div className="game-details">
      {(facts.length > 0 || hasLinks) && (
        <HudCard title="Künye">
          {facts.length > 0 && (
            <dl className="kv">
              {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          )}
          {hasLinks && (
            <p className="game-details__links">
              {d.sourceUrl && <a className="pixel-btn pixel-btn--secondary" href={d.sourceUrl} target="_blank" rel="noopener noreferrer">Kaynak kodu ↗</a>}
              {d.trailerUrl && <a className="pixel-btn pixel-btn--secondary" href={d.trailerUrl} target="_blank" rel="noopener noreferrer">Tanıtım videosu ↗</a>}
            </p>
          )}
        </HudCard>
      )}
      {d.howToPlay && (
        <HudCard title="Nasıl oynanır">
          <p className="game-page__desc">{d.howToPlay}</p>
        </HudCard>
      )}
      {d.trailer && (
        <HudCard title="Tanıtım videosu">
          <video className="game-details__video" src={gameMediaUrl(d.trailer.id)} controls preload="metadata" aria-label={`${title} tanıtım videosu`} />
        </HudCard>
      )}
      {d.screenshots.length > 0 && (
        <section aria-labelledby="ekran-goruntuleri">
          <h2 id="ekran-goruntuleri" className="section-title">Ekran görüntüleri</h2>
          <ul className="game-shots">
            {d.screenshots.map((m, i) => (
              <li key={m.id}>
                <a href={gameMediaUrl(m.id)} target="_blank" rel="noopener noreferrer">
                  <img className="game-shots__img" src={gameMediaUrl(m.id)} alt={`${title}: ekran görüntüsü ${i + 1}`} loading="lazy" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {d.credits.length > 0 && (
        <HudCard title="Ekip">
          <ul className="credits">
            {d.credits.map((c, i) => (
              <li key={i} className="credits__item">
                <span className="credits__name">{c.name}</span>
                <span className="credits__role">{c.role ?? "Görev belirtilmedi"}</span>
              </li>
            ))}
          </ul>
        </HudCard>
      )}
    </div>
  );
}
