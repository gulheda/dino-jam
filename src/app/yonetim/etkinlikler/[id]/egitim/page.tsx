import type { Metadata } from "next";
import Link from "next/link";
import { planSessionAction } from "@/app/actions/training";
import { SessionPlanFields } from "@/components/training/SessionPlanFields";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, Alert, SubmitButton } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { STATE_LABEL, dayKey, hhmm } from "@/lib/training";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { eventInstructors, listSchedule } from "@/server/services/training";

export const metadata: Metadata = { title: "Eğitim" };
export const dynamic = "force-dynamic";

/** Organizatör: eğitim takvimi planlama (FR-06.1). */
export default async function TrainingAdminPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ iptal?: string }> }) {
  const [{ id }, { iptal }] = await Promise.all([params, searchParams]);
  const s = await requireUser(`/yonetim/etkinlikler/${id}/egitim`);
  const db = await getDb();
  const instructors = await orNotFound(eventInstructors(db, s.actor, id));
  const list = await listSchedule(db, s.actor, id);
  return (
    <div className="teams">
      {iptal && <Alert tone="ok">Oturum iptal edildi; katılımcılara ve eğitmenlere bildirim kuyruğa alındı.</Alert>}
      <HudCard title="Takvim" badge={<span className="badge badge--cyan">{list.length} OTURUM</span>}>
        {list.length === 0 ? (
          <div className="checkin"><Dino pose="look" size={112} label="Etrafa bakan Dino" /><p>Henüz oturum yok. İlkini aşağıdan ekle.</p></div>
        ) : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Eğitim takvimi">
            <table className="table">
              <thead><tr><th scope="col">Gün</th><th scope="col">Saat</th><th scope="col">Oturum</th><th scope="col">Eğitmenler</th><th scope="col">Durum</th><th scope="col"><span className="sr-only">İşlem</span></th></tr></thead>
              <tbody>
                {list.map((x) => (
                  <tr key={x.id}>
                    <td>{dayKey(x.startsAt)}</td><td>{hhmm(x.startsAt)}–{hhmm(x.endsAt)}</td>
                    <td><Link href={`/egitim/${x.id}`}>{x.title}</Link>{x.location && <><br /><small className="field__help">{x.location}</small></>}</td>
                    <td>{x.instructors.map((i) => i.fullName).join(", ") || "—"}</td>
                    <td><span className={`badge ${STATE_LABEL[x.state][1]}`}>{STATE_LABEL[x.state][0]}</span></td>
                    <td><Link className="pixel-btn pixel-btn--secondary" href={`/yonetim/etkinlikler/${id}/egitim/${x.id}`}>Düzenle</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </HudCard>
      <HudCard title="Oturum ekle">
        <ActionForm action={planSessionAction} hidden={{ eventId: id }}>
          <SessionPlanFields instructors={instructors} />
          <SubmitButton pendingText="Ekleniyor…">Takvime ekle</SubmitButton>
        </ActionForm>
        <p className="field__help">Yoklama QR'ı ve süre onayı Yoklama ve Hakediş sekmelerinde.</p>
      </HudCard>
    </div>
  );
}
