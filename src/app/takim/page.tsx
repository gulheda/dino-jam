import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { SkillBadge } from "@/components/teams/SkillBadge";
import { Dino } from "@/components/ui/Dino";
import { HudCard } from "@/components/ui/HudCard";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { getTeamSpace, myTeam } from "@/server/services/teams";

export const metadata: Metadata = { title: "Takım üssü" };
export const dynamic = "force-dynamic";

/** SCR-11: katılımcının takımı. Üyelik her istekte okunur; çıkarılan üye boş durumu görür (AT-12). */
export default async function TeamBasePage() {
  const s = await requireUser("/takim");
  const role = s.roles.find((r) => r.role === "participant" && r.eventId === s.session.activeEventId) ?? s.roles.find((r) => r.role === "participant");
  const db = await getDb();
  const mine = role?.eventId ? await myTeam(db, s.actor, role.eventId) : null;
  const space = mine ? await getTeamSpace(db, s.actor, mine.id) : null;
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner team-base">
          <p className="eyebrow">SCR-11 · Takım üssü</p>
          {space ? (
            <>
              <h1 className="auth__title">{space.name.toUpperCase()}</h1>
              <p className="field__help">{space.eventName} · {space.members.length} kişi</p>
              <HudCard active title="Takım üyeleri">
                <ul className="team-members">
                  {space.members.map((m) => <li key={m.userId}><span>{m.fullName}{m.userId === s.user.id && <span className="field__help"> (sen)</span>}</span><SkillBadge skill={m.skill} /></li>)}
                </ul>
              </HudCard>
              <p className="field__help">Görevler, devlog ve destek talepleri jam başlayınca burada açılacak.</p>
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
