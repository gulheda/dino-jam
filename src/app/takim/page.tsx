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
  const board = space ? await teamBoard(db, s.actor, space.id) : null;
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
              <HudCard active title="Takım üyeleri">
                <ul className="team-members">
                  {space.members.map((m) => <li key={m.userId}><span>{m.fullName}{m.userId === s.user.id && <span className="field__help"> (sen)</span>}</span><SkillBadge skill={m.skill} /></li>)}
                </ul>
              </HudCard>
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
