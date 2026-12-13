"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Dino } from "@/components/ui/Dino";
import { MediaThumb } from "./MediaThumb";

type Item = { id: string; kind: "photo" | "video"; caption: string; album: string | null; tags: string[]; likes: number };

const SLIDE_MS = 6000;
const POLL_MS = 20000;

/** Arcade ekranı: 6 sn'de bir sıradaki kare; 20 sn'de bir yeni onaylananlar sıraya eklenir. */
export function LiveWall({ event, initial }: { event: { slug: string; name: string }; initial: Item[] }) {
  const [items, setItems] = useState(initial);
  const [i, setI] = useState(0);
  const [fresh, setFresh] = useState(0);
  const [offline, setOffline] = useState(false);
  const known = useRef(new Set(initial.map((x) => x.id)));

  useEffect(() => {
    const t = setInterval(() => setI((n) => n + 1), SLIDE_MS);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let stop = false;
    const poll = async () => {
      try {
        const r = await fetch(`/api/medya?etkinlik=${encodeURIComponent(event.slug)}`, { cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        const data = (await r.json()) as { items: Item[] };
        if (stop) return;
        const added = data.items.filter((x) => !known.current.has(x.id));
        for (const x of added) known.current.add(x.id);
        setItems(data.items);
        if (added.length) setFresh((n) => n + added.length);
        setOffline(false);
      } catch {
        if (!stop) setOffline(true);
      }
    };
    const t = setInterval(poll, POLL_MS);
    return () => { stop = true; clearInterval(t); };
  }, [event.slug]);

  const photos = items.filter((x) => x.kind === "photo");
  const pool = photos.length ? photos : items;
  const cur = pool.length ? pool[i % pool.length]! : null;
  const next = pool.length > 1 ? [1, 2, 3].map((k) => pool[(i + k) % pool.length]!).filter((x, k, a) => x.id !== cur?.id && a.findIndex((y) => y.id === x.id) === k) : [];

  return (
    <main id="icerik" className="live">
      <header className="live__bar">
        <span className="live__on" aria-hidden>● CANLI</span>
        <h1 className="live__title">{event.name} · MEDYA DUVARI</h1>
        <span className="live__score" aria-live="polite">{fresh > 0 ? `+${fresh} YENİ` : `${items.length} KARE`}</span>
        <Link className="live__exit" href="/medya">Çık</Link>
      </header>
      {cur ? (
        <div className="live__stage">
          <figure key={cur.id} className="live__frame">
            <MediaThumb id={cur.id} kind={cur.kind} caption={cur.caption} />
            <figcaption className="live__caption">
              <span>{cur.caption || "Kamptan bir kare"}</span>
              <span className="live__meta">{cur.tags.map((t) => `#${t}`).join(" ")} {cur.likes ? `♥ ${cur.likes}` : ""}</span>
            </figcaption>
          </figure>
          {next.length > 0 && (
            <aside className="live__next" aria-label="Sıradaki kareler">
              <p className="live__label">SIRADAKİ</p>
              {next.map((x) => <div key={x.id} className="live__thumb"><MediaThumb id={x.id} kind={x.kind} caption={x.caption} /></div>)}
            </aside>
          )}
        </div>
      ) : (
        <div className="live__empty">
          <Dino pose="look" size={224} label="Etrafa bakan Dino" />
          <p>Duvar ilk kareyi bekliyor. Telefonundan <strong>/medya</strong> adresine gir, paylaş!</p>
        </div>
      )}
      {offline && <p className="live__offline" role="status">Bağlantı koptu; son kareler gösteriliyor, yeniden deneniyor…</p>}
    </main>
  );
}
