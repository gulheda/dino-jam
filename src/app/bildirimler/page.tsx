import type { Metadata } from "next";
import Link from "next/link";
import { markAllReadAction, markReadAction } from "@/app/actions/notifications";
import { PanelBar } from "@/components/auth/PanelBar";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { HudCard } from "@/components/ui/HudCard";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { myNotifications } from "@/server/services/notifications";

export const metadata: Metadata = { title: "Bildirimler" };
export const dynamic = "force-dynamic";

const fmt = (d: Date | null) => (d ? d.toLocaleString("tr-TR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Istanbul" }) : "");

/** SCR-07 bildirim kutusu: rolüne ve etkinliğine yönelik yayınlanmış duyurular (FR-14.1). */
export default async function NotificationsPage() {
  const s = await requireUser("/bildirimler");
  const list = await myNotifications(await getDb(), s.actor);
  const unread = list.filter((n) => !n.readAt).length;
  const groups = [...new Map(list.map((n) => [n.eventId, { name: n.eventName, items: list.filter((x) => x.eventId === n.eventId) }])).values()];
  return (
    <>
      <TopBar />
      <main id="icerik" className="panel">
        <PanelBar s={s} />
        <div className="container panel__body">
          <p className="eyebrow">SCR-07 · Bildirimler</p>
          <div className="admin-head">
            <h1 className="section-title">Bildirimler</h1>
            {unread > 0 && <form action={markAllReadAction}><button type="submit" className="pixel-btn pixel-btn--secondary">Tümünü okundu say ({unread})</button></form>}
          </div>
          {list.length === 0 ? (
            <div className="checkin">
              <Dino pose="look" size={168} label="Etrafa bakan Dino" />
              <p>Henüz sana yönelik duyuru yok. Organizatör bir şey paylaşınca burada ve zilde görünecek.</p>
              <Link className="pixel-btn pixel-btn--secondary" href="/panel">Panele dön</Link>
            </div>
          ) : groups.map((g) => (
            <section key={g.name} aria-label={g.name} className="notif-group">
              {groups.length > 1 && <h2 className="section-title">{g.name}</h2>}
              <ol className="notif-list">
                {g.items.map((n) => (
                  <li key={n.id} className={n.readAt ? "notif notif--read" : "notif notif--new"}>
                    <HudCard active={!n.readAt} title={n.title} badge={n.readAt ? <span className="badge badge--muted">OKUNDU</span> : <span className="badge badge--neon">YENİ</span>}>
                      <p className="notif__meta">{fmt(n.publishedAt)}{groups.length === 1 && ` · ${n.eventName}`}</p>
                      <p className="notif__body">{n.body}</p>
                      {!n.readAt && (
                        <form action={markReadAction}>
                          <input type="hidden" name="id" value={n.id} />
                          <button type="submit" className="pixel-btn pixel-btn--secondary">Okundu</button>
                        </form>
                      )}
                    </HudCard>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      </main>
    </>
  );
}
