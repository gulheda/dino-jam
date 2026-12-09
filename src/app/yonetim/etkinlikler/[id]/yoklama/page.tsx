import type { Metadata } from "next";
import Link from "next/link";
import { createSessionAction, deleteSessionAction } from "@/app/actions/attendance";
import { DateTimeField } from "@/components/admin/ListEditor";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, Field, SubmitButton } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { shortDate } from "@/lib/format";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { attendanceReport, listSessions } from "@/server/services/attendance";

export const metadata: Metadata = { title: "Yoklama" };
export const dynamic = "force-dynamic";

const time = (d: Date) => d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

export default async function EventAttendancePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser(`/yonetim/etkinlikler/${id}/yoklama`);
  const db = await getDb();
  const [report, sessions] = await Promise.all([orNotFound(attendanceReport(db, s.actor, id)), listSessions(db, s.actor, id)]);
  const now = new Date();
  const warned = report.rows.filter((r) => r.warn).length;

  return (
    <div className="attendance-admin">
      <div className="stat-row">
        <HudCard title="Oturum"><p className="stat">{report.total}</p></HudCard>
        <HudCard title="Biten"><p className="stat">{report.ended}</p></HudCard>
        <HudCard title="Katılımcı"><p className="stat">{report.rows.length}</p></HudCard>
        <HudCard title={`Eşik altı (%${report.threshold})`}><p className="stat">{warned}</p></HudCard>
      </div>

      <section aria-labelledby="oturumlar">
        <h2 id="oturumlar" className="hud-title">Oturumlar</h2>
        {sessions.length === 0 ? (
          <div className="empty"><Dino pose="look" size={112} label="Etrafa bakan Dino" /><p>Henüz oturum yok. Aşağıdan ilk eğitim oturumunu ekle.</p></div>
        ) : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Oturumlar">
            <table className="table">
              <thead><tr><th scope="col">Oturum</th><th scope="col">Zaman</th><th scope="col">Eğitmen</th><th scope="col">Gelen</th><th scope="col"><span className="sr-only">Eylem</span></th></tr></thead>
              <tbody>
                {sessions.map((x) => (
                  <tr key={x.id}>
                    <td><strong>{x.title}</strong>{x.location && <><br /><span className="field__help">{x.location}</span></>}</td>
                    <td>{shortDate(x.startsAt)} · {time(x.startsAt)}–{time(x.endsAt)}{x.endsAt <= now && <><br /><span className="field__help">bitti</span></>}</td>
                    <td>{x.instructor ?? <span className="field__help">—</span>}</td>
                    <td className="font-mono">{x.count}</td>
                    <td><div className="admissions__actions">
                      <Link className="pixel-btn pixel-btn--primary table__btn" href={`/yoklama/oturum/${x.id}`}>QR / liste<span className="sr-only">: {x.title}</span></Link>
                      {x.count === 0 && (
                        <ActionForm action={deleteSessionAction} hidden={{ eventId: id, sessionId: x.id }} className="inline-form">
                          <SubmitButton variant="secondary" pendingText="…">Sil<span className="sr-only">: {x.title}</span></SubmitButton>
                        </ActionForm>
                      )}
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <HudCard title="Yeni oturum">
        <ActionForm action={createSessionAction} hidden={{ eventId: id }} className="form form--row">
          <Field name="title" label="Başlık" maxLength={120} />
          <DateTimeField name="startsAt" label="Başlangıç" initial={null} required />
          <DateTimeField name="endsAt" label="Bitiş" initial={null} required />
          <Field name="location" label="Yer" required={false} maxLength={120} />
          <Field name="instructorEmail" label="Eğitmen e-postası" type="email" required={false} help="Etkinlikte eğitmen rolü olan biri" />
          <SubmitButton pendingText="Ekleniyor…">Oturum ekle</SubmitButton>
        </ActionForm>
      </HudCard>

      <section aria-labelledby="devam">
        <h2 id="devam" className="hud-title">Devam oranı</h2>
        <p className="field__help">Yalnızca bitmiş oturumlar sayılır; mazeretli oturum hesaptan düşer. Eşik: %{report.threshold} (Yapılandırma merkezi → Yoklama).</p>
        {report.rows.length === 0 ? <p className="field__help">Henüz katılımcı yok.</p> : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Devam oranı">
            <table className="table">
              <thead><tr><th scope="col">Katılımcı</th><th scope="col">Katıldığı / sayılan</th><th scope="col">Oran</th></tr></thead>
              <tbody>
                {report.rows.map((r) => (
                  <tr key={r.userId} className={r.warn ? "is-warn" : ""}>
                    <td><strong>{r.fullName}</strong> {r.warn && <span className="badge badge--brick">UYARI</span>}</td>
                    <td className="font-mono">{r.attended} / {r.counted}</td>
                    <td className="font-mono">{r.rate === null ? "—" : `%${r.rate}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
