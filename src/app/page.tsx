import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { ParallaxScene } from "@/components/scene/ParallaxScene";
import { SceneLayers } from "@/components/scene/SceneLayers";
import { Reveal3D } from "@/components/scene/Reveal3D";
import { World3D } from "@/components/scene/World3D";
import { Splash } from "@/components/scene/Splash";
import { Countdown } from "@/components/ui/Countdown";
import { Dino } from "@/components/ui/Dino";
import { DinoGuide } from "@/components/ui/DinoGuide";
import { HudCard } from "@/components/ui/HudCard";
import { PixelButton } from "@/components/ui/PixelButton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { shortDate, stageState } from "@/lib/format";
import { themeLayout, themeStyle } from "@/lib/theme";
import { getDb } from "@/server/db/client";
import { getLandingData } from "@/server/services/events";

export const dynamic = "force-dynamic";

const STATE_BADGE = { done: "done", active: "active", upcoming: "upcoming" } as const;

export default async function Home() {
  const now = new Date();
  const { event, stages, news, theme, nextMilestone, archived, faqs } = await getLandingData(await getDb(), now);
  const applicationOpen = !!event?.applicationOpensAt && event.applicationOpensAt <= now
    && (!event.applicationClosesAt || now < event.applicationClosesAt);

  const tickerItems = [
    ...news.map((n) => ({ key: n.id, label: n.title, href: "/#etkinlik", meta: n.publishedAt ? shortDate(n.publishedAt) : "" })),
    ...archived.map((a) => ({ key: a.slug, label: `${a.name} — Hall of Fame`, href: `/arsiv/${a.slug}`, meta: String(a.year) })),
  ];

  return (
    <div style={themeStyle(theme?.tokens)}>
      <Splash title={event?.name ?? "DINO JAM"} />
      <TopBar />
      <main id="icerik">
        {/* SCR-01 · Hero: afiş sahnesi, 5 parallax katman */}
        <section className="hero" aria-labelledby="hero-title">
          <h1 id="hero-title" className="sr-only">{event?.name ?? "DINO JAM"}</h1>
          <ParallaxScene label="Balıkesir kampüs sahnesi: Saat Kulesi, BAÜN binası ve Balıkesir Teknokent önünde devre çizgili zeminde duran Dino">
            <SceneLayers calm={themeLayout(theme?.tokens) === "sade"} />
            <World3D />
            <div className="hero__dino">
              <Dino pose="idle" size={168} label="Dino" />
              <Dino pose="run" size={168} label="" />
              <span className="hero__shadow" aria-hidden="true" />
            </div>
          </ParallaxScene>
          <a href="#baslat" className="hero__scroll">▼ KAYDIR</a>
        </section>

        <Reveal3D className="logo-band" label="Etkinlik">
          <p className="logo-band__title" aria-hidden="true">DINO JAM</p>
          {event ? (
            <>
              <p className="logo-band__sub">BAÜN Oyun Geliştirme Kampı · {event.year}</p>
              <p className="logo-band__tagline">{event.tagline}</p>
            </>
          ) : (
            <p className="logo-band__tagline">Şu an açık bir etkinlik yok. Geçmiş yıllara arşivden göz atabilirsin.</p>
          )}
        </Reveal3D>

        {event && (
          <section id="baslat" className="start">
            <div className="container start__grid">
              {nextMilestone ? (
                <Countdown target={nextMilestone.at.toISOString()} serverNow={now.toISOString()} label={nextMilestone.label} />
              ) : <p className="eyebrow">Takvim yakında açıklanacak</p>}
              <div className="start__cta">
                {applicationOpen ? (
                  <>
                    <PixelButton href="/basvuru">▶ Press Start</PixelButton>
                    <p className="start__note">Kontenjan {event.quota} kişi. Başvuru 4 adım, yaklaşık 5 dakika.</p>
                  </>
                ) : (
                  <>
                    <StatusBadge status="locked" label="BAŞVURU KAPALI" />
                    <p className="start__note">Başvuru dönemi açıldığında bu düğme aktif olur.</p>
                  </>
                )}
              </div>
            </div>
          </section>
        )}

        {tickerItems.length > 0 && (
          <section className="ticker" aria-labelledby="ticker-title">
            <div className="ticker__inner">
              <h2 id="ticker-title" className="ticker__label">● ŞU AN OYNANIYOR</h2>
              <div className="ticker__viewport" tabIndex={0} aria-label="Duyurular ve öne çıkanlar">
                <ul className="ticker__track">
                  {[...tickerItems, ...tickerItems].map((item, i) => (
                    <li key={`${item.key}-${i}`} className="ticker__item" aria-hidden={i >= tickerItems.length || undefined}>
                      <span className="ticker__num">{String((i % tickerItems.length) + 1).padStart(2, "0")}</span>
                      <Link href={item.href} tabIndex={i >= tickerItems.length ? -1 : undefined}>{item.label}</Link>
                      <span className="font-mono" style={{ color: "var(--color-text-muted)", fontSize: 12 }}>{item.meta}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        )}

        {event && stages.length > 0 && (
          <section id="etkinlik" className="worlds" aria-labelledby="worlds-title">
            <div className="container">
              <p className="eyebrow">Bölüm haritası</p>
              <h2 id="worlds-title" className="section-title">Kamptan jam’e 7 dünya</h2>
              <p style={{ color: "var(--color-text-muted)", maxWidth: 620 }}>
                Etkinlik bir oyun gibi ilerler. Yanan dünya şu an oynanan bölüm; Dino da orada seni bekliyor.
              </p>
              <ol className="worlds__path">
                {stages.map((s) => {
                  const state = stageState(s.startsAt, s.endsAt, now);
                  return (
                    <HudCard as="li" key={s.id} active={state === "active"} className={`world hud-card--${state}`}>
                      {state === "active" && <span className="world__dino"><Dino pose="jump" size={28} label="Dino bu bölümde" /></span>}
                      <span className="world__code">DÜNYA {s.code}</span>
                      <p className="world__title">{s.title}</p>
                      <p className="world__dates">{shortDate(s.startsAt)} – {shortDate(s.endsAt)}</p>
                      <StatusBadge status={STATE_BADGE[state]} />
                    </HudCard>
                  );
                })}
              </ol>
            </div>
          </section>
        )}
        {faqs.length > 0 && (
          <section className="faq" aria-labelledby="sss-baslik">
            <div className="container">
              <p className="eyebrow">Yardım</p>
              <h2 id="sss-baslik" className="section-title">Sık sorulan sorular</h2>
              <div className="faq__list">
                {faqs.map((f) => (
                  <details key={f.question} className="faq__item">
                    <summary>{f.question}</summary>
                    <p>{f.answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="footer">
        <div className="container footer__grid">
          <div>
            <p className="eyebrow">Arşiv kapısı</p>
            {archived.length ? (
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {archived.map((a) => <li key={a.slug}><Link href={`/arsiv/${a.slug}`}>{a.name}</Link></li>)}
              </ul>
            ) : <p style={{ margin: 0 }}>Henüz arşivlenmiş etkinlik yok.</p>}
          </div>
          <p style={{ margin: 0 }}>Balıkesir Üniversitesi · Balıkesir Teknokent</p>
        </div>
      </footer>

      <DinoGuide id="landing" message={applicationOpen ? "Selam, ben Dino! Başvurmak için PRESS START'a bas, sonucu buradan takip edebilirsin." : "Selam, ben Dino! Bölüm haritasından etkinliğin nerede olduğunu görebilirsin."} />
    </div>
  );
}
