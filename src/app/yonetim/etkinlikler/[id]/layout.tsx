import Link from "next/link";
import type { ReactNode } from "react";
import { PanelBar } from "@/components/auth/PanelBar";
import { TopBar } from "@/components/TopBar";
import { Alert } from "@/components/ui/Form";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EventTabs } from "@/components/admin/EventTabs";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { getEventForEdit } from "@/server/services/event-admin";

export default async function EventAdminLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser(`/yonetim/etkinlikler/${id}`);
  const { event, readOnly } = await orNotFound(getEventForEdit(await getDb(), s.actor, id));
  return (
    <>
      <TopBar />
      <main id="icerik" className="panel">
        <PanelBar s={s} />
        <div className="container panel__body">
          <p className="eyebrow"><Link href="/yonetim/etkinlikler">Etkinlikler</Link> / {event.slug}</p>
          <div className="admin-head">
            <h1 className="section-title">{event.name}</h1>
            <StatusBadge status={event.status} />
          </div>
          <EventTabs id={id} />
          {readOnly && <Alert tone="info">Bu etkinlik arşivlendi; tüm bilgiler salt okunur.</Alert>}
          {children}
        </div>
      </main>
    </>
  );
}
