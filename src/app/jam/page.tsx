import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { JamArena } from "@/components/jam/JamArena";
import { Dino } from "@/components/ui/Dino";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { getJamState } from "@/server/services/jam";
import { myTeam } from "@/server/services/teams";

export const metadata: Metadata = { title: "Jam arenası" };
export const dynamic = "force-dynamic";

/** SCR-12 Jam arenası. */
export default async function JamPage() {
  const s = await requireUser("/jam");
  const role = s.roles.find((r) => r.eventId && r.eventId === s.session.activeEventId) ?? s.roles.find((r) => r.eventId);
  const db = await getDb();
  const st = role?.eventId ? await getJamState(db, s.actor, role.eventId).catch(() => null) : null;
  const team = st && role?.role === "participant" ? await myTeam(db, s.actor, st.id) : null;
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner">
          <p className="eyebrow">SCR-12 · Dünya 3-1</p>
          <h1 className="auth__title">JAM ARENASI</h1>
          {st ? (
            <JamArena
              eventId={st.id} eventName={st.name} theme={st.theme} serverNow={st.serverNow.toISOString()}
              themeRevealAt={st.themeRevealAt?.toISOString() ?? null} jamStartsAt={st.jamStartsAt?.toISOString() ?? null} jamEndsAt={st.jamEndsAt?.toISOString() ?? null}
              extensions={st.extensions.map((x) => ({ minutes: x.minutes, reason: x.reason }))} hasTeam={!!team}
            />
          ) : (
            <div className="checkin">
              <Dino pose="look" size={168} label="Etrafa bakan Dino" />
              <p>Bir etkinlikte rolün olmadığı için arena kapalı.</p>
              <Link className="pixel-btn pixel-btn--secondary" href="/panel">Panele dön</Link>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
