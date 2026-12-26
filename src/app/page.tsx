import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { ParallaxScene } from "@/components/scene/ParallaxScene";
import { SceneLayers } from "@/components/scene/SceneLayers";
import { HeroDino } from "@/components/scene/HeroDino";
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
import { SPONSOR_TIERS } from "@/lib/budget";
import { StaffList } from "@/components/event/StaffList";
import { currentSession } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";

export const dynamic = "force-dynamic";

const clock = (d: Date) => d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
const STATE_BADGE = { done: "done", active: "active", upcoming: "upcoming" } as const;

export default async function Home({ searchParams }: { searchParams: Promise<{ onizleme?: string }> }) {
  const now = new Date();
  const { onizleme } = await searchParams;
  // Yayın ön izlemesi (ödev 02): ?onizleme=<etkinlik> yalnızca o etkinliği yönetebilen kişiye açılır.
  const preview = onizleme ? { eventId: onizleme, actor: (await currentSession())?.actor ?? null } : undefined;
  const { event, stages, program, news, theme, nextMilestone, archived, faqs, sponsors, staff, visibility } =
    await orNotFound(getLandingData(await getDb(), now, preview));
  const applicationOpen = !!event?.applicationOpensAt && event.applicationOpensAt <= now
    && (!event.applicationClosesAt || now < event.applicationClosesAt);

  // Hero: şu an oynanan (yoksa sıradaki) aşama
  const current = stages.find((st) => stageState(st.startsAt, st.endsAt, now) !== "done");

  const tickerItems = [
    ...news.map((n) => ({ key: n.id, label: n.title, href: "/#etkinlik", meta: n.publishedAt ? shortDate(n.publishedAt) : "" })),
    ...archived.map((a) => ({ key: a.slug, label: `${a.name} — Hall of Fame`, href: `/arsiv/${a.slug}`, meta: String(a.year) })),
  ];

  return (
    <div className="landing" style={themeStyle(theme?.tokens)}>
      {!preview && <Splash title={event?.name ?? "DINO JAM"} />}
      <TopBar />
      {preview && event && (
        <p className="preview-bar" role="status">ÖN İZLEME · {event.name} ({event.status === "published" ? "yayında" : event.status === "draft" ? "taslak" : "arşiv"}) · Ziyaretçiler bu sayfayı yayına alındığında görür. <Link href={`/yonetim/etkinlikler/${event.id}`}>Editöre dön</Link></p>
      )}
      <main id="icerik">
        {/* SCR-01 · Hero: 5 katman piksel parallax + yaşayan Dino + oyun HUD'u */}
        <section className="hero" aria-labelledby="hero-title">
          <ParallaxScene label="Balıkesir kampüs sahnesi: Saat Kulesi, BAÜN binası ve Balıkesir Teknokent önünde devre çizgili zeminde dolaşan Dino">
            <SceneLayers calm={themeLayout(theme?.tokens) === "sade"} />
            <HeroDino />
          </ParallaxScene>
          <div className="hero__shade" aria-hidden="true" />

          <div id="baslat" className="hero__hud">
            <p className="hero__eyebrow">
              <span className="hero__live" aria-hidden="true" />
              {current ? <>{stageState(current.startsAt, current.endsAt, now) === "active" ? "ŞU AN" : "SIRADAKİ"}: {current.title}</> : "BAÜN · OYUN GELİŞTİRME KAMPI"}
            </p>
            <h1 id="hero-title" className="hero__title">{event?.name ?? "DINO JAM"}</h1>
            <p className="hero__sub">BAÜN Oyun Geliştirme Kampı + Game Jam{event ? ` · ${event.year}` : ""}</p>
            <p className="hero__tagline">{event ? event.tagline : "Şu an açık bir etkinlik yok. Geçmiş yıllara arşivden göz atabilirsin."}</p>

            {event && (
              <div className="hero__cta">
                {applicationOpen ? (
                  <span data-dino-cheer=""><PixelButton href="/basvuru">▶ Press Start</PixelButton></span>
                ) : (
                  <StatusBadge status="locked" label="BAŞVURU KAPALI" />
                )}
                <a href="#etkinlik" className="hero__link" data-dino-cheer="">Bölüm haritası ↓</a>
              </div>
            )}
            {event && <p className="hero__note">{applicationOpen ? `${visibility.showQuota ? `Kontenjan ${event.quota} kişi · ` : ""}başvuru 4 adım, yaklaşık 5 dakika.` : "Başvuru dönemi açıldığında Press Start aktif olur."}</p>}

          </div>

          <div className="hero__bottom">
            {event && nextMilestone && (
              <div className="hero__countdown">
                <Countdown target={nextMilestone.at.toISOString()} serverNow={now.toISOString()} label={nextMilestone.label} />
              </div>
            )}

            {event && (
              <ul className="hero__stats" aria-label="Kısa bilgiler">
                {visibility.showQuota && <li><b>{event.quota}</b> kontenjan</li>}
                <li><b>{stages.length}</b> dünya</li>
                <li><b>{archived.length}</b> arşiv yılı</li>
              </ul>
            )}
          </div>
          <a href="#etkinlik" className="hero__scroll">▼ KAYDIR</a>
        </section>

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
              <h2 id="worlds-title" className="section-title">Kamptan jam’e {stages.length} dünya</h2>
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
        {program.length > 0 && (
          <section id="takvim" className="event-info" aria-labelledby="takvim-baslik">
            <div className="container">
              <p className="eyebrow">Etkinlik takvimi</p>
              <h2 id="takvim-baslik" className="section-title">Kamp programı</h2>
              <ol className="program">
                {program.map((t) => (
                  <li key={t.title + t.startsAt.toISOString()} className="program__item hud-card chamfer">
                    <p className="program__when font-mono">{shortDate(t.startsAt)} · {clock(t.startsAt)}–{clock(t.endsAt)}{t.location ? ` · ${t.location}` : ""}</p>
                    <p className="program__title">{t.title}</p>
                    {t.instructors.length > 0 && <p className="staff__title">{t.instructors.join(", ")}</p>}
                    {t.description && <p className="staff__bio">{t.description}</p>}
                  </li>
                ))}
              </ol>
            </div>
          </section>
        )}
        {event && (event.location || event.contactEmail || event.rules) && (
          <section id="bilgi" className="event-info" aria-labelledby="bilgi-baslik">
            <div className="container">
              <p className="eyebrow">Etkinlik</p>
              <h2 id="bilgi-baslik" className="section-title">Nerede, kime sorulur?</h2>
              <div className="event-info__grid">
                {(event.location || event.contactEmail) && (
                  <HudCard title="Konum ve iletişim">
                    <dl className="kv">
                      {event.location && <div><dt>Konum</dt><dd>{event.location}</dd></div>}
                      {event.contactEmail && <div><dt>İletişim</dt><dd><a href={`mailto:${event.contactEmail}`}>{event.contactEmail}</a></dd></div>}
                    </dl>
                  </HudCard>
                )}
                {event.rules && (
                  <HudCard title="Kurallar">
                    <div className="event-info__rules">{event.rules.split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}</div>
                  </HudCard>
                )}
              </div>
            </div>
          </section>
        )}
        {staff.length > 0 && (
          <section className="team-section" aria-labelledby="ekip-baslik">
            <div className="container">
              <p className="eyebrow">Ekip</p>
              <h2 id="ekip-baslik" className="section-title">Organizatörler ve eğitmenler</h2>
              <StaffList staff={staff} />
            </div>
          </section>
        )}
        {sponsors.length > 0 && (
          <section className="sponsors" aria-labelledby="sponsor-baslik">
            <div className="container">
              <p className="eyebrow">Destekçiler</p>
              <h2 id="sponsor-baslik" className="section-title">Sponsorlar</h2>
              <ul className="sponsors__list">
                {sponsors.map((sp) => (
                  <li key={sp.id} className={`sponsors__item sponsors__item--${sp.tier}`}>
                    <span className="sponsors__tier">{SPONSOR_TIERS[sp.tier]}</span>
                    {sp.websiteUrl
                      ? <a className="sponsors__name" href={sp.websiteUrl} target="_blank" rel="noopener noreferrer sponsored">{sp.name}</a>
                      : <span className="sponsors__name">{sp.name}</span>}
                  </li>
                ))}
              </ul>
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
          <address className="footer__contact">
            <span className="eyebrow">İletişim</span>
            Balıkesir Teknokent · Balıkesir Üniversitesi Çağış Yerleşkesi, Altıeylül/Balıkesir<br />
            <a href="tel:+902666121100">0266 612 11 00</a> · <a href="https://www.bauntek.com.tr" target="_blank" rel="noopener noreferrer">bauntek.com.tr</a>
          </address>
        </div>
      </footer>

      <DinoGuide id="landing" message={applicationOpen ? "Selam, ben Dino! Başvurmak için PRESS START'a bas, sonucu buradan takip edebilirsin." : "Selam, ben Dino! Bölüm haritasından etkinliğin nerede olduğunu görebilirsin."} />
    </div>
  );
}
