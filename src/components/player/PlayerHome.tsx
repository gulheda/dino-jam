import Link from "next/link";
import type { ReactNode } from "react";
import { Countdown } from "@/components/ui/Countdown";
import { Dino } from "@/components/ui/Dino";
import { DinoToast } from "@/components/ui/DinoToast";
import { HudCard } from "@/components/ui/HudCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { GAME_STATUS_LABEL } from "@/lib/games";
import { shortDate } from "@/lib/format";
import type { PlayerDashboard } from "@/server/services/player";

const INVENTORY: [string, string][] = [
  ["/panel", "Panel"], ["/egitim", "Eğitim"], ["/girdiler", "Girdiler"], ["/takim", "Takım"], ["/takim/oyun", "Oyun"],
  ["/jam", "Jam"], ["/sertifikalarim", "Sertifikalar"], ["/bildirimler", "Bildirimler"], ["/harita", "Harita"],
];

const SUBMIT_LABEL = ["Henüz sürüm yok", "Sürüm yüklendi", "Kesinleşti", "Yayında"];

/** SCR-07 Oyuncu paneli kabuğu: envanter menüsü, HUD şeridi, ilerleme, sıradaki görev, takım, duyurular, başarımlar. */
export function PlayerHome({ d, eventId, now, children }: { d: PlayerDashboard; eventId: string; now: Date; children?: ReactNode }) {
  const p = d.progress;
  return (
    <div className="player">
      <nav className="player__inv" aria-label="Envanter">
        <p className="player__inv-title font-hud">Envanter</p>
        <ul>
          {INVENTORY.map(([href, label]) => (
            <li key={href}><Link href={href} aria-current={href === "/panel" ? "page" : undefined}>{label}</Link></li>
          ))}
        </ul>
      </nav>

      <div className="player__main">
        <div className="player__hud hud-card chamfer">
          <div>
            <p className="player__hud-event font-hud">{d.event.name}</p>
            <p className="player__hud-stage">{d.event.activeStage ? <>DÜNYA {d.event.activeStage.code} · <strong>{d.event.activeStage.title}</strong></> : "Bölüm arası"}</p>
          </div>
          {d.event.nextStage && (
            <Countdown target={d.event.nextStage.startsAt.toISOString()} serverNow={now.toISOString()} label={`SIRADAKİ: ${d.event.nextStage.title.toLocaleUpperCase("tr")}`} />
          )}
        </div>

        <HudCard title="İlerleme">
          <div className="player__bars">
            <ProgressBar label="Başvuru · onaylandı" value={p.application.step} max={p.application.max} />
            <ProgressBar label={p.attendance.rate === null ? "Devam · henüz oturum bitmedi" : `Devam · eşik %${p.attendance.threshold}`} value={p.attendance.rate ?? 0} max={100} />
            <ProgressBar label={p.inputs ? `Yaratıcı girdi${p.inputs.open ? "" : " · sandık kilitli"}` : "Yaratıcı girdi · tanımlanmadı"} value={p.inputs?.filled ?? 0} max={p.inputs?.required ?? 1} />
            <ProgressBar label={`Teslim · ${SUBMIT_LABEL[p.submission.step]}`} value={p.submission.step} max={p.submission.max} />
          </div>
        </HudCard>

        <div className="player__row">
          <HudCard active title="Sıradaki görev" badge={<span className="badge badge--neon">GÖREV</span>}>
            <p className="player__task">{d.nextTask.title}</p>
            <p>{d.nextTask.detail}</p>
            <Link className="pixel-btn pixel-btn--primary" href={d.nextTask.href}>{d.nextTask.cta}</Link>
          </HudCard>
          <HudCard title="Takımım" badge={d.team ? <span className="badge badge--neon">{d.team.size} KİŞİ</span> : undefined}>
            {d.team ? (
              <>
                <p className="player__task">{d.team.name}</p>
                {d.game && <p className="field__help">Oyun: <strong>{GAME_STATUS_LABEL[d.game.status]}</strong> · {d.game.versions} slot</p>}
                <div className="admin-grid__actions">
                  <Link className="pixel-btn pixel-btn--primary" href="/takim">Takım üssü</Link>
                  <Link className="pixel-btn pixel-btn--secondary" href="/takim/oyun">SAVE GAME</Link>
                </div>
              </>
            ) : (
              <div className="player__empty">
                <Dino pose="look" size={56} label="Etrafa bakan Dino" />
                <p>Henüz takımın yok. Takımlar açıklandığında ya da organizatör seni bir takıma eklediğinde burada görünür.</p>
              </div>
            )}
          </HudCard>
        </div>

        <div className="player__row">
          <HudCard title="Son duyurular">
            {d.news.length === 0 ? <p className="field__help">Henüz duyuru yok.</p> : (
              <ul className="player__news">
                {d.news.map((n) => (
                  <li key={n.id}>{n.unread && <span className="badge badge--cyan">YENİ</span>} <Link href="/bildirimler">{n.title}</Link> <span className="field__help">· {shortDate(n.publishedAt)}</span></li>
                ))}
              </ul>
            )}
          </HudCard>
          <HudCard title="Başarımlar" badge={<span className="badge badge--cyan">{d.achievements.filter((a) => a.unlocked).length}/{d.achievements.length}</span>}>
            <ul className="player__ach">
              {d.achievements.map((a) => (
                <li key={a.id} className={a.unlocked ? "is-on" : undefined}>
                  <span aria-hidden="true" className="player__ach-icon">{a.unlocked ? "★" : "☆"}</span>
                  {a.title}<span className="sr-only">{a.unlocked ? ", açıldı" : ", kilitli"}</span>
                </li>
              ))}
            </ul>
          </HudCard>
        </div>

        {children}
      </div>
      <DinoToast scope={eventId} achievements={d.achievements} />
    </div>
  );
}
