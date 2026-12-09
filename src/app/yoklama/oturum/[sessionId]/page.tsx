import type { Metadata } from "next";
import Link from "next/link";
import { PanelBar } from "@/components/auth/PanelBar";
import { TopBar } from "@/components/TopBar";
import { QrDisplay } from "@/components/attendance/QrDisplay";
import { RosterTable } from "@/components/attendance/RosterTable";
import { Dino } from "@/components/ui/Dino";
import { HudCard } from "@/components/ui/HudCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { shortDate } from "@/lib/format";
import { can } from "@/server/auth/can";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { sessionRoster } from "@/server/services/attendance";

export const metadata: Metadata = { title: "QR yoklama" };
export const dynamic = "force-dynamic";

const time = (d: Date) => d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

/** SCR-09 göster: eğitmen/organizatör QR'ı yansıtır, listeyi elle düzeltir. */
export default async function SessionAttendancePage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const s = await requireUser(`/yoklama/oturum/${sessionId}`);
  const { session, rows } = await orNotFound(sessionRoster(await getDb(), s.actor, sessionId));
  const came = rows.filter((r) => r.status === "present" || r.status === "late").length;
  return (
    <>
      <TopBar />
      <main id="icerik" className="panel">
        <PanelBar s={s} />
        <div className="container panel__body">
          <p className="eyebrow">
            {can(s.actor, "event.manage", { eventId: session.eventId }) ? <Link href={`/yonetim/etkinlikler/${session.eventId}/yoklama`}>{session.eventName} / Yoklama</Link> : session.eventName}
          </p>
          <h1 className="section-title">{session.title}</h1>
          <p className="qr-head">{shortDate(session.startsAt)} · {time(session.startsAt)}–{time(session.endsAt)}{session.location && ` · ${session.location}`}</p>
          <div className="attend">
            <HudCard active title="QR yoklama"><QrDisplay sessionId={session.id} /></HudCard>
            <div className="attend__list">
              <ProgressBar value={came} max={rows.length} label="Gelen katılımcı" />
              {rows.length === 0
                ? <div className="empty"><Dino pose="look" size={112} label="Etrafa bakan Dino" /><p>Bu etkinlikte henüz katılımcı yok. Kabul edilen adaylar burada görünür.</p></div>
                : <RosterTable sessionId={session.id} rows={rows} />}
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
