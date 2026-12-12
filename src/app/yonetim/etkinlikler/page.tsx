import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { copyEventAction } from "@/app/actions/events";
import { PanelBar } from "@/components/auth/PanelBar";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, Field, SelectField, SubmitButton } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { listManagedEvents } from "@/server/services/event-admin";

export const metadata: Metadata = { title: "Etkinlikler" };
export const dynamic = "force-dynamic";

export default async function EventsAdminPage() {
  const s = await requireUser("/yonetim/etkinlikler");
  if (!s.actor.roles.some((r) => r.role === "organizer" || r.role === "admin")) notFound();
  const list = await listManagedEvents(await getDb(), s.actor);
  const nextYear = (list[0]?.year ?? new Date().getFullYear()) + 1;
  return (
    <>
      <TopBar />
      <main id="icerik" className="panel">
        <PanelBar s={s} />
        <div className="container panel__body">
          <p className="eyebrow">SCR-21 · Kontrol odası</p>
          <div className="report__head">
            <h1 className="section-title">Etkinlikler</h1>
            <Link className="pixel-btn pixel-btn--secondary" href="/yonetim/raporlar">Yıllar arası raporlar</Link>
          </div>
          {list.length === 0 ? (
            <div className="empty"><Dino pose="look" size={112} label="Etrafa bakan Dino" /><p>Yönettiğin bir etkinlik yok.</p></div>
          ) : (
            <ul className="admin-grid">
              {list.map((e) => (
                <HudCard as="li" key={e.id} title={e.name} badge={<StatusBadge status={e.status} />}>
                  <p className="font-mono">{e.slug} · {e.year}</p>
                  <div className="admin-grid__actions">
                    <Link className="pixel-btn pixel-btn--secondary" href={`/yonetim/etkinlikler/${e.id}`}>Düzenle</Link>
                    <Link className="pixel-btn pixel-btn--secondary" href={`/yonetim/etkinlikler/${e.id}/ayarlar`}>Ayarlar</Link>
                  </div>
                </HudCard>
              ))}
            </ul>
          )}
          {list.length > 0 && (
            <HudCard title="Yeni yıl için kopyala">
              <p>Aşamalar, form alanları, SSS, ayarlar ve güncel tema kopyalanır; tarihler yıl farkı kadar kayar. Başvurular kopyalanmaz. Yeni etkinlik taslak olarak açılır.</p>
              <ActionForm action={copyEventAction} className="form form--row">
                <SelectField name="sourceId" label="Kaynak etkinlik" options={list.map((e) => [e.id, e.name])} defaultValue={list[0]!.id} />
                <Field name="name" label="Yeni ad" defaultValue={`DINO JAM ${nextYear}`} />
                <Field name="slug" label="Kısa ad (slug)" defaultValue={`dino-jam-${nextYear}`} />
                <Field name="year" label="Yıl" type="number" defaultValue={String(nextYear)} min={2020} max={2100} />
                <SubmitButton pendingText="Kopyalanıyor…">Kopyala</SubmitButton>
              </ActionForm>
            </HudCard>
          )}
        </div>
      </main>
    </>
  );
}
