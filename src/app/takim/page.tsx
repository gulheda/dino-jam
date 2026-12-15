import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { TeamBoard } from "@/components/jam/TeamBoard";
import { SkillBadge } from "@/components/teams/SkillBadge";
import { Dino } from "@/components/ui/Dino";
import { HudCard } from "@/components/ui/HudCard";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { teamBoard } from "@/server/services/jam";
import { teamChest } from "@/server/services/creative";
import { ChestItems } from "@/components/creative/ChestItems";
import { Countdown } from "@/components/ui/Countdown";
import { teamWorkspace } from "@/server/services/operations";
import { getTeamSpace, myTeam } from "@/server/services/teams";

export const metadata: Metadata = { title: "Takım üssü" };
export const dynamic = "force-dynamic";

/** SCR-11: takım üssü. Üyelik her istekte okunur (AT-12). Organizatör ?id= ile izler. */
export default async function TeamBasePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const s = await requireUser(id ? `/takim?id=${encodeURIComponent(id)}` : "/takim");
  const db = await getDb();
  const role = s.roles.find((r) => r.role === "participant" && r.eventId === s.session.activeEventId) ?? s.roles.find((r) => r.role === "participant");
  const teamId = id ?? (role?.eventId ? (await myTeam(db, s.actor, role.eventId))?.id : undefined);
  const space = teamId ? await orNotFound(getTeamSpace(db, s.actor, teamId)) : null;
  const now = new Date();
  const ws = space ? await teamWorkspace(db, space.id) : null;
  const [board, chest] = space ? await Promise.all([teamBoard(db, s.actor, space.id), teamChest(db, s.actor, space.id, now)]) : [null, null];
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner apply__inner--wide team-base">
          <p className="eyebrow">SCR-11 · Takım üssü</p>
          {space && board ? (
            <>
              <h1 className="auth__title">{space.name.toUpperCase()}</h1>
              <p className="field__help">{space.eventName} · {space.members.length} kişi · <Link href="/jam">Jam arenası</Link> · <Link href="/takim/oyun">Oyun kaydı</Link></p>
              <p className="field__help">Çalışma alanı: <strong>{ws ? ws.name : "henüz atanmadı"}</strong>{ws?.note && ` · ${ws.note}`}</p>
              <HudCard active title="Takım üyeleri">
                <ul className="team-members">
                  {space.members.map((m) => <li key={m.userId}><span>{m.fullName}{m.userId === s.user.id && <span className="field__help"> (sen)</span>}</span><SkillBadge skill={m.skill} /></li>)}
                </ul>
              </HudCard>
              {chest && (chest.drawn || chest.open) && (
                <HudCard active={chest.open} title="Yaratıcı sandık" badge={<span className={`badge ${chest.open ? "badge--neon" : "badge--muted"}`}>{chest.open ? `${chest.items.length} GİRDİ` : "KİLİTLİ"}</span>}>
                  {chest.items.length > 0 ? (
                    <>
                      <p>Başka katılımcıların yazdığı girdiler. Oyununa en az birini kat; jüri tema uyumunda bakabilir.</p>
                      <ChestItems items={chest.items} />
                      {!chest.open && <p className="field__help">Organizatör önizlemesi: takım bu sandığı tema açıklanınca görür.</p>}
                    </>
                  ) : chest.open ? <p>Sandık boş çıktı: havuzda bu takıma uygun girdi yoktu.</p> : (
                    <>
                      <div className="chest-locked"><div className="chest" aria-hidden="true"><span className="chest__lid" /><span className="chest__body" /><span className="chest__lock" /></div></div>
                      <p>Sandık hazır, tema açıklandığında açılır.</p>
                      {chest.opensAt && <Countdown target={chest.opensAt.toISOString()} serverNow={now.toISOString()} label="Sandığın açılmasına" />}
                    </>
                  )}
                </HudCard>
              )}
              <TeamBoard b={board} members={space.members} />
            </>
          ) : (
            <div className="checkin">
              <Dino pose="look" size={168} label="Etrafa bakan Dino" />
              <h1 className="auth__title">TAKIM ÜSSÜ</h1>
              <p>{role ? "Şu an bir takımda değilsin. Takımlar açıklandığında ya da organizatör seni bir takıma eklediğinde burada belirecek." : "Takım üssü yalnızca kampa kabul edilmiş katılımcılar içindir."}</p>
              <Link className="pixel-btn pixel-btn--secondary" href="/panel">Panele dön</Link>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
