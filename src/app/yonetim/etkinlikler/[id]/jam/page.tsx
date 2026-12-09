import type { Metadata } from "next";
import Link from "next/link";
import { extendJamAction, setJamThemeAction } from "@/app/actions/jam";
import { ActionForm, Field, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { getJamState, jamMonitor, openTicketCount } from "@/server/services/jam";

export const metadata: Metadata = { title: "Jam" };
export const dynamic = "force-dynamic";

const fmt = (d: Date | null) => (d ? d.toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" }) : "—");
const PHASE = { unscheduled: "TAKVİM YOK", waiting: "TEMA GİZLİ", revealed: "TEMA AÇIK", running: "SÜRÜYOR", ended: "BİTTİ" } as const;

export default async function JamAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser(`/yonetim/etkinlikler/${id}/jam`);
  const db = await getDb();
  const monitor = await orNotFound(jamMonitor(db, s.actor, id));
  const [st, open] = await Promise.all([getJamState(db, s.actor, id), openTicketCount(db, s.actor, id)]);
  const canExtend = !!st.jamEndsAt && st.phase !== "ended";
  return (
    <div className="teams">
      <div className="payouts__grid">
        <HudCard title="Jam teması" badge={<span className={`badge ${st.theme ? "badge--neon" : "badge--muted"}`}>{PHASE[st.phase]}</span>}>
          {st.theme ? (
            <p className="arena__theme arena__theme--small">{st.theme}</p>
          ) : (
            <>
              <p>{st.hasTheme ? "Tema kaydedildi ve gizli." : "Henüz tema girilmedi."} Açıklanma: <strong>{fmt(st.themeRevealAt)}</strong></p>
              <p className="field__help">Tema açıklanana kadar kimse, sen dahil, göremez. Yazım hatası yaptıysan yeniden kaydet.</p>
              <ActionForm action={setJamThemeAction} hidden={{ eventId: id }} className="form form--row">
                <Field name="theme" label={st.hasTheme ? "Yeni tema" : "Tema"} maxLength={120} autoComplete="off" />
                <SubmitButton pendingText="Kaydediliyor…">Temayı kaydet</SubmitButton>
              </ActionForm>
            </>
          )}
        </HudCard>
        <HudCard title="Takvim">
          <dl className="kv">
            <div><dt>Tema açıklanma</dt><dd>{fmt(st.themeRevealAt)}</dd></div>
            <div><dt>Jam başlangıcı</dt><dd>{fmt(st.jamStartsAt)}</dd></div>
            <div><dt>Jam bitişi</dt><dd>{fmt(st.jamEndsAt)}</dd></div>
          </dl>
          <Link className="field__help" href={`/yonetim/etkinlikler/${id}`}>Tarihleri Etkinlik sekmesinde değiştir</Link>
          {canExtend ? (
            <ActionForm action={extendJamAction} hidden={{ eventId: id }} className="form">
              <Field name="minutes" label="Uzatma (dakika)" type="number" inputMode="numeric" min={5} max={720} />
              <TextAreaField name="reason" label="Gerekçe" maxLength={300} help="Arenada katılımcılara gösterilir." />
              <SubmitButton variant="secondary" pendingText="Uzatılıyor…">Süreyi uzat</SubmitButton>
            </ActionForm>
          ) : <p className="field__help">{st.jamEndsAt ? "Jam bitti; süre uzatılamaz." : "Uzatma için önce jam bitişini gir."}</p>}
          {st.extensions.length > 0 && (
            <ul className="arena__ext" aria-label="Uzatma geçmişi">
              {st.extensions.map((x, i) => <li key={i}><span className="badge badge--cyan">+{x.minutes} DK</span> {x.reason} <span className="field__help">· {fmt(x.createdAt)}</span></li>)}
            </ul>
          )}
        </HudCard>
      </div>

      <section aria-labelledby="izleme">
        <div className="payouts__head">
          <h2 id="izleme" className="hud-title">Takım izleme</h2>
          <Link className="pixel-btn pixel-btn--secondary" href={`/destek?etkinlik=${id}`}>Destek talepleri · {open} açık</Link>
        </div>
        {monitor.length === 0 ? <p className="field__help">Henüz takım yok. Takımlar sekmesinden oluşturabilirsin.</p> : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Takım izleme">
            <table className="table">
              <thead><tr><th scope="col">Takım</th><th scope="col">Görevler</th><th scope="col" className="num">Devlog</th><th scope="col" className="num">Açık talep</th><th scope="col">Son hareket</th></tr></thead>
              <tbody>
                {monitor.map((t) => (
                  <tr key={t.teamId}>
                    <td><Link href={`/takim?id=${t.teamId}`}>{t.name}</Link><br /><span className="field__help">{t.members} kişi</span></td>
                    <td>{t.tasksTotal === 0 ? <span className="field__help">görev yok</span> : <ProgressBar value={t.tasksDone} max={t.tasksTotal} label={`${t.tasksDone}/${t.tasksTotal} bitti`} />}</td>
                    <td className="num font-mono">{t.devlogs}</td>
                    <td className="num font-mono">{t.openTickets > 0 ? <span className="badge badge--brick">{t.openTickets}</span> : 0}</td>
                    <td>{t.lastActivity ? fmt(t.lastActivity) : <span className="field__help">—</span>}</td>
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
