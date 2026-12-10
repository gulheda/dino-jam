import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { HudCard } from "@/components/ui/HudCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { listJuryGames } from "@/server/services/jury";

export const metadata: Metadata = { title: "Jüri masası" };
export const dynamic = "force-dynamic";

const STATUS = { none: ["PUANLANMADI", "badge--muted"], draft: ["TASLAK", "badge--cyan"], submitted: ["GÖNDERİLDİ", "badge--neon"] } as const;

/** SCR-15: jüri masası, oyun listesi. */
export default async function JuryListPage() {
  const s = await requireUser("/juri");
  const role = s.roles.find((r) => r.role === "jury" && r.eventId === s.session.activeEventId) ?? s.roles.find((r) => r.role === "jury");
  const data = role?.eventId ? await orNotFound(listJuryGames(await getDb(), s.actor, role.eventId)) : null;
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner apply__inner--wide">
          <p className="eyebrow">SCR-15 · Jüri masası</p>
          <h1 className="auth__title">JÜRİ MASASI</h1>
          {!data ? (
            <div className="checkin">
              <Dino pose="look" size={168} label="Etrafa bakan Dino" />
              <p>Jüri masası yalnızca bir etkinliğe jüri olarak atanmış kişiler içindir.</p>
              <Link className="pixel-btn pixel-btn--secondary" href="/panel">Panele dön</Link>
            </div>
          ) : (
            <>
              <p className="field__help">{data.event.name}{data.locked && " · Sonuçlar açıklandı; puanlar kilitli."}</p>
              <ProgressBar value={data.done} max={Math.max(1, data.total)} label={`${data.done}/${data.total} oyun puanlandı`} />
              {data.games.length === 0 ? (
                <div className="checkin">
                  <Dino pose="look" size={112} label="Etrafa bakan Dino" />
                  <p>Henüz kesinleşmiş oyun yok. Takımlar teslim ettikçe burada belirecek.</p>
                </div>
              ) : (
                <ul className="jury-list">
                  {data.games.map((g) => (
                    <li key={g.gameId}>
                      <HudCard title={g.title} badge={<span className={`badge ${STATUS[g.myStatus][1]}`}>{STATUS[g.myStatus][0]}</span>} active={g.myStatus === "none"}>
                        <p>{g.teamName}</p>
                        <Link className={`pixel-btn ${g.myStatus === "submitted" ? "pixel-btn--secondary" : "pixel-btn--primary"}`} href={`/juri/${g.gameId}`}>
                          {g.myStatus === "none" ? "Oyna ve puanla" : g.myStatus === "draft" ? "Taslağa devam et" : "Puanını gör"}
                        </Link>
                      </HudCard>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </main>
    </>
  );
}
