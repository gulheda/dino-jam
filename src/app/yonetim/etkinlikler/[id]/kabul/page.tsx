import type { Metadata } from "next";
import Link from "next/link";
import { applyShortlistAction, retryEmailAction } from "@/app/actions/admission";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, Alert, SubmitButton } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { APP_STATUS } from "@/lib/application-status";
import { shortDate } from "@/lib/format";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { can } from "@/server/auth/can";
import { getDb } from "@/server/db/client";
import { listAdmissions } from "@/server/services/admission";
import { buildShortlist } from "@/server/services/review";

export const metadata: Metadata = { title: "Kabul ve davetler" };
export const dynamic = "force-dynamic";

const MAIL: Record<string, [string, string]> = { pending: ["badge--cyan", "SIRADA"], sent: ["badge--neon", "GÖNDERİLDİ"], failed: ["badge--brick", "HATA"] };
const TEMPLATE: Record<string, string> = { application_accepted: "Davetiye", waitlist_invited: "Yedekten davet", application_rejected: "Ret bildirimi" };

function remaining(deadline: Date, now: Date) {
  const h = Math.round((deadline.getTime() - now.getTime()) / 3600_000);
  if (h <= 0) return "süre doldu";
  return h >= 48 ? `${Math.floor(h / 24)} gün kaldı` : `${h} saat kaldı`;
}

export default async function AdmissionsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser(`/yonetim/etkinlikler/${id}/kabul`);
  const db = await getDb();
  const [{ counts, rows, archived }, shortlist] = await Promise.all([orNotFound(listAdmissions(db, s.actor, id)), buildShortlist(db, s.actor, id)]);
  const canDecide = can(s.actor, "application.decide", { eventId: id }) && !archived;
  const now = new Date();
  const toAccept = Math.min(counts.free, shortlist.primary.length + shortlist.waitlist.length);
  const toWait = Math.max(0, Math.min(shortlist.waitlistSize - counts.waitlisted, shortlist.primary.length + shortlist.waitlist.length - toAccept));

  return (
    <div className="admissions">
      <div className="stat-row">
        <HudCard title="Kontenjan"><p className="stat">{counts.quota}</p></HudCard>
        <HudCard title="Onay bekleyen"><p className="stat">{counts.accepted}</p></HudCard>
        <HudCard title="Onaylayan"><p className="stat">{counts.confirmed}</p></HudCard>
        <HudCard title="Boş yer"><p className="stat">{counts.free}</p></HudCard>
      </div>
      <ProgressBar value={counts.filled} max={counts.quota} label="Doluluk (kabul + onay)" />

      {canDecide && (
        <HudCard title="Asil listeyi uygula">
          <p>Adaylar sekmesindeki sıralamaya göre <strong>{toAccept}</strong> aday kabul edilir, <strong>{toWait}</strong> aday yedeğe alınır. Kabul edilenlere hesap açılır ve davetiye e-postası gider; {` `}katılımı <strong>son onay tarihine</strong> kadar onaylamayanın yerine sıradaki yedek davet edilir.</p>
          {shortlist.unreviewed > 0 && <Alert tone="info">{shortlist.unreviewed} aday henüz puanlanmadı; bu adaylar listeye girmez. <Link href={`/yonetim/etkinlikler/${id}/adaylar`}>Adaylara git</Link></Alert>}
          {toAccept + toWait > 0 ? (
            <ActionForm action={applyShortlistAction} hidden={{ eventId: id }} className="inline-form">
              <SubmitButton pendingText="Uygulanıyor…">{`${toAccept} kabul, ${toWait} yedek: uygula`}</SubmitButton>
            </ActionForm>
          ) : <p className="field__help">Şu an uygulanacak aday yok: kontenjan ve yedek listesi dolu ya da puanlanmış aday kalmadı.</p>}
        </HudCard>
      )}

      {rows.length === 0 ? (
        <div className="empty"><Dino pose="look" size={112} label="Etrafa bakan Dino" /><p>Henüz karar verilmedi. Önce <Link href={`/yonetim/etkinlikler/${id}/adaylar`}>Adaylar</Link> sekmesinden puanla, sonra asil listeyi uygula.</p></div>
      ) : (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Kararlar ve davetler">
          <table className="table admissions__table">
            <thead><tr><th scope="col">Aday</th><th scope="col">Durum</th><th scope="col">Son onay</th><th scope="col">E-posta</th><th scope="col"><span className="sr-only">Eylem</span></th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const [b, l] = APP_STATUS[r.status] ?? ["pending", r.status];
                const mail = r.email ? MAIL[r.email.status] : null;
                return (
                  <tr key={r.id}>
                    <td><strong>{r.fullName}</strong><br /><span className="field__help">{r.department} · {r.classYear}. sınıf</span></td>
                    <td><StatusBadge status={b} label={r.status === "waitlisted" && r.waitlistRank ? `${l} · ${r.waitlistRank}` : l} /></td>
                    <td>{r.status === "accepted" && r.confirmDeadline ? <>{shortDate(r.confirmDeadline)}<br /><span className="field__help">{remaining(r.confirmDeadline, now)}</span></>
                      : r.respondedAt ? <span className="field__help">yanıt: {shortDate(r.respondedAt)}</span> : <span className="field__help">—</span>}</td>
                    <td>{r.email && mail ? <>
                      <span className={`badge ${mail[0]}`}>{mail[1]}</span> <span className="field__help">{TEMPLATE[r.email.template] ?? r.email.template}</span>
                      {r.email.status === "failed" && <><br /><span className="field__help">{r.email.attempts} deneme · {r.email.lastError}</span></>}
                    </> : <span className="field__help">—</span>}</td>
                    <td><div className="admissions__actions">
                      {r.email?.status === "failed" && canDecide && (
                        <ActionForm action={retryEmailAction} hidden={{ eventId: id, outboxId: r.email.id }} className="inline-form">
                          <SubmitButton variant="secondary" pendingText="…">Yeniden dene<span className="sr-only">: {r.fullName}</span></SubmitButton>
                        </ActionForm>
                      )}
                      <Link className="pixel-btn pixel-btn--secondary table__btn" href={`/yonetim/etkinlikler/${id}/adaylar/${r.id}`}>Kart<span className="sr-only">: {r.fullName}</span></Link>
                    </div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
