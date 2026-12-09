import { logoutAction, switchRoleAction } from "@/app/actions/auth";
import { ROLE_LABEL } from "@/lib/format";
import type { SessionInfo } from "@/server/services/auth";

/** HUD çubuğu: KARAKTER SEÇ + kullanıcı adı + Çıkış. JS kapalıyken de çalışır (Uygula düğmesi). */
export function PanelBar({ s }: { s: SessionInfo }) {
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
        <span className="panelbar__user">{s.user.fullName}</span>
        <form action={logoutAction}><button type="submit" className="pixel-btn pixel-btn--secondary">Çıkış</button></form>
      </div>
    </div>
  );
}
