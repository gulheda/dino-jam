import Link from "next/link";
import { getDb } from "@/server/db/client";
import { unreadCount } from "@/server/services/notifications";
import { logoutAction, switchRoleAction } from "@/app/actions/auth";
import { ROLE_LABEL } from "@/lib/format";
import type { SessionInfo } from "@/server/services/auth";

/** HUD zili: piksel çizim + okunmamış rozeti. */
function Bell({ unread }: { unread: number }) {
  const label = unread ? `Bildirimler, ${unread} okunmamış` : "Bildirimler";
  return (
    <Link href="/bildirimler" className={`bell${unread ? " bell--on" : ""}`} aria-label={label} title={label}>
      <svg viewBox="0 0 12 12" width="24" height="24" aria-hidden="true" shapeRendering="crispEdges" fill="currentColor">
        <rect x="5" y="0" width="2" height="1" /><rect x="4" y="1" width="4" height="1" /><rect x="3" y="2" width="6" height="4" />
        <rect x="2" y="6" width="8" height="2" /><rect x="1" y="8" width="10" height="1" /><rect x="5" y="10" width="2" height="1" />
      </svg>
      {unread > 0 && <span className="bell__badge" aria-hidden="true">{unread > 9 ? "9+" : unread}</span>}
    </Link>
  );
}

/** HUD çubuğu: KARAKTER SEÇ + bildirim zili + kullanıcı adı + Çıkış. JS kapalıyken de çalışır (Uygula düğmesi). */
export async function PanelBar({ s }: { s: SessionInfo }) {
  const unread = await unreadCount(await getDb(), s.actor).catch(() => 0);
  const active = `${s.session.activeEventId ?? ""}|${s.session.activeRole ?? ""}`;
  return (
    <div className="panelbar">
      <div className="container panelbar__inner">
        {s.roles.length > 0 && (
          <form action={switchRoleAction} className="panelbar__switch">
            <label htmlFor="character" className="font-hud">Karakter seç</label>
            <select id="character" name="character" defaultValue={active} className="prefs__select">
              {s.roles.map((r) => (
                <option key={`${r.eventId}|${r.role}`} value={`${r.eventId ?? ""}|${r.role}`}>
                  {r.eventName ? `${r.eventName} · ` : ""}{ROLE_LABEL[r.role] ?? r.role}
                </option>
              ))}
            </select>
            <button type="submit" className="pixel-btn pixel-btn--secondary panelbar__apply">Uygula</button>
          </form>
        )}
        <Bell unread={unread} />
        <span className="panelbar__user">{s.user.fullName}</span>
        <form action={logoutAction}><button type="submit" className="pixel-btn pixel-btn--secondary">Çıkış</button></form>
      </div>
    </div>
  );
}
