import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { CampusMap } from "@/components/scene/CampusMap";
import { placeCards } from "@/lib/campus-map";
import { getDb } from "@/server/db/client";
import { getMapData } from "@/server/services/campus-map";

export const metadata: Metadata = { title: "Kampüs haritası" };
export const dynamic = "force-dynamic";

/** SCR-02: Piksel Kampüs Haritası. Harita bir kısayoldur; aynı bağlantılar yandaki düz listede de var. */
export default async function MapPage() {
  const cards = placeCards(await getMapData(await getDb()));
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner apply__inner--wide">
          <p className="eyebrow">SCR-02 · Vitrin</p>
          <h1 className="auth__title">PİKSEL KAMPÜS HARİTASI</h1>
          <div className="campus-page">
            <CampusMap cards={cards} />
            <nav className="campus-list" aria-labelledby="campus-list-title">
              <h2 id="campus-list-title" className="hud-title">Haritasız gezin</h2>
              <ul>
                {cards.map((c) => (
                  <li key={c.id} className="hud-card chamfer">
                    <h3 className="hud-card__title">{c.name}</h3>
                    <p className="campus__blurb">{c.blurb}</p>
                    <p className="campus__info">{c.info}</p>
                    {c.links.length > 0 && (
                      <ul className="campus__links">
                        {c.links.map((l) => <li key={l.href}><Link href={l.href}>{l.label}</Link>{l.login && <span className="campus__login"> · giriş gerekir</span>}</li>)}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>
      </main>
    </>
  );
}
