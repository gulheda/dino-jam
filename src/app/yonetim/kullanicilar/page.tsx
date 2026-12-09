import type { Metadata } from "next";
import { AssignRoleForm, ActiveToggle } from "@/components/auth/UserAdmin";
import { PanelBar } from "@/components/auth/PanelBar";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { HudCard } from "@/components/ui/HudCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ROLE_LABEL } from "@/lib/format";
import { requireCan } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { listEventsForAdmin } from "@/server/services/events";
import { listUsers } from "@/server/services/users";

export const metadata: Metadata = { title: "Kullanıcılar" };
export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const s = await requireCan("system.manage", "/yonetim/kullanicilar");
  const db = await getDb();
  const [rows, evs] = await Promise.all([listUsers(db, s.actor), listEventsForAdmin(db, s.actor)]);
  return (
    <>
      <TopBar />
      <main id="icerik" className="panel">
        <PanelBar s={s} />
        <div className="container panel__body">
          <p className="eyebrow">SCR-30 · Ana bilgisayar</p>
          <h1 className="section-title">Kullanıcılar</h1>
          {rows.length === 0 ? (
            <div className="empty"><Dino pose="look" size={112} label="Etrafa bakan Dino" /><p>Henüz kullanıcı yok.</p></div>
          ) : (
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Kullanıcı tablosu">
              <table className="table">
                <thead><tr><th scope="col">Ad</th><th scope="col">E-posta</th><th scope="col">Durum</th><th scope="col">Roller</th><th scope="col">Eylem</th></tr></thead>
                <tbody>
                  {rows.map((u) => (
                    <tr key={u.id}>
                      <td>{u.fullName}</td>
                      <td className="font-mono">{u.email}</td>
                      <td>{u.isActive ? <StatusBadge status="active" /> : <StatusBadge status="locked" label="PASİF" />}</td>
                      <td>{u.roles.length ? u.roles.map((r, i) => (
                        <span key={i} className="badge badge--cyan table__role">{r.eventName ? `${r.eventName} · ` : ""}{ROLE_LABEL[r.role]}</span>
                      )) : <span className="field__help">Rol yok</span>}</td>
                      <td><ActiveToggle userId={u.id} isActive={u.isActive} self={u.id === s.user.id} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <HudCard title="Rol ata" className="panel__section">
            <AssignRoleForm users={rows.map(({ id, fullName }) => ({ id, fullName }))} events={evs} />
          </HudCard>
        </div>
      </main>
    </>
  );
}
