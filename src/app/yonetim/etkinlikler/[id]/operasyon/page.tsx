import type { Metadata } from "next";
import Link from "next/link";
import {
  addWorkspaceAction, assignWorkspaceAction, autoAssignAction, createStaffTaskAction, deleteStaffTaskAction, deleteWorkspaceAction, setStaffTaskStatusAction,
} from "@/app/actions/operations";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, Field, SelectField, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { STAFF_TASK_STATUS_BADGE, STAFF_TASK_STATUS_LABEL } from "@/lib/operations";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { operationsBoard } from "@/server/services/operations";

export const metadata: Metadata = { title: "Operasyon" };
export const dynamic = "force-dynamic";

const STATUS_LABEL = STAFF_TASK_STATUS_LABEL;
const STATUS_BADGE = STAFF_TASK_STATUS_BADGE;
const when = (d: Date) => d.toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
const mb = (b: number) => `${(b / (1024 * 1024)).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} MB`;

function Empty({ text }: { text: string }) {
  return <div className="player__empty"><Dino pose="look" size={56} label="Etrafa bakan Dino" /><p>{text}</p></div>;
}

/** Operasyon (ödev 17, 24): çalışma alanı tahsisi, ekip görevleri, depolama kullanımı ve saklama politikası. */
export default async function OperationsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser(`/yonetim/etkinlikler/${id}/operasyon`);
  const b = await orNotFound(operationsBoard(await getDb(), s.actor, id));
  const hid = { eventId: id };
  const ro = b.readOnly;
  const wsOpts: [string, string][] = [["", "Yer yok"], ...b.workspaces.map((w): [string, string] => [w.id, w.capacity ? `${w.name} (${w.teams.length}/${w.capacity})` : w.name])];
  const staffOpts: [string, string][] = [["", "Atanmadı"], ...b.staff.map((x): [string, string] => [x.id, x.fullName])];
  const q = b.usage.quotas;

  return (
    <div className="budget">
      <div className="report__head">
        <p className="eyebrow">Operasyon · {b.event.name}</p>
        <nav className="report__export" aria-label="Bölümler">
          <a className="chip" href="#alanlar">Çalışma alanları</a><a className="chip" href="#gorevler">Ekip görevleri</a><a className="chip" href="#depolama">Depolama</a>
        </nav>
      </div>

      {/* ── Çalışma alanları ── */}
      <section id="alanlar" aria-labelledby="op-ws" className="budget__section">
        <h2 id="op-ws" className="section-title">Çalışma alanları</h2>
        <p className="field__help">Salon, laboratuvar ya da masa grubu tanımla; takımları yerleştir. Takım yerini takım üssünde görür.</p>
        <div className="budget__split">
          <HudCard title="Alanlar" badge={<span className="badge badge--cyan">{b.teams.length - b.unassigned.length}/{b.teams.length} takım yerleşti</span>}>
            {b.workspaces.length === 0 ? <Empty text="Henüz çalışma alanı yok. Sağdan ilk alanı ekle." /> : (
              <ul className="ops-ws">
                {b.workspaces.map((w) => (
                  <li key={w.id} className="ops-ws__item">
                    <div className="ops-ws__head">
                      <strong>{w.name}</strong>
                      <span className="badge badge--muted">{w.capacity ? `${w.teams.length}/${w.capacity}` : `${w.teams.length} takım`}</span>
                    </div>
                    {w.note && <p className="field__help">{w.note}</p>}
                    <p className="ops-ws__teams">{w.teams.length ? w.teams.map((t) => t.name).join(", ") : "Boş"}</p>
                    {!ro && (
                      <ActionForm action={deleteWorkspaceAction} hidden={{ ...hid, id: w.id }} className="inline-form">
                        <SubmitButton variant="danger" pendingText="…">Alanı kaldır</SubmitButton>
                      </ActionForm>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {!ro && b.workspaces.length > 0 && b.unassigned.length > 0 && (
              <ActionForm action={autoAssignAction} hidden={hid} className="inline-form">
                <SubmitButton variant="secondary" pendingText="Yerleştiriliyor…">Yeri olmayan {b.unassigned.length} takımı otomatik yerleştir</SubmitButton>
              </ActionForm>
            )}
          </HudCard>
          {!ro && (
            <HudCard title="Alan ekle">
              <ActionForm action={addWorkspaceAction} hidden={hid}>
                <Field name="name" label="Ad" maxLength={60} help="Ör. Teknokent Salon A, Lab 2" autoComplete="off" />
                <Field name="capacity" label="Kapasite (takım)" type="number" inputMode="numeric" min={1} max={200} required={false} help="Boş bırakılırsa sınırsız." />
                <Field name="note" label="Not" required={false} maxLength={200} help="Kat, masa numarası, priz durumu…" autoComplete="off" />
                <SubmitButton pendingText="Ekleniyor…">Ekle</SubmitButton>
              </ActionForm>
            </HudCard>
          )}
        </div>
        {b.teams.length === 0 ? <Empty text="Takımlar oluşunca burada yerleştirilir." /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Takım</th><th>Yer</th></tr></thead>
              <tbody>
                {b.teams.map((t) => (
                  <tr key={t.id}>
                    <td>{t.name}</td>
                    <td>
                      {ro ? (b.workspaces.find((w) => w.id === t.workspaceId)?.name ?? "—") : (
                        <ActionForm action={assignWorkspaceAction} hidden={{ ...hid, teamId: t.id }} className="form ops-assign">
                          <SelectField name="workspaceId" label={`${t.name} yeri`} required={false} defaultValue={t.workspaceId ?? ""} options={wsOpts} />
                          <SubmitButton variant="secondary" pendingText="…">Kaydet</SubmitButton>
                        </ActionForm>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ── Ekip görevleri ── */}
      <section id="gorevler" aria-labelledby="op-tk" className="budget__section">
        <h2 id="op-tk" className="section-title">Ekip görevleri</h2>
        <p className="field__help">Organizatörler, eğitmenler ve jüri arasında iş dağılımı. Atanan kişi görevi panelinde görür ve durumunu kendisi günceller.</p>
        <div className="budget__split">
          <HudCard title="Görevler" badge={<span className="badge badge--cyan">{b.tasks.filter((t) => t.status !== "done").length} açık</span>}>
            {b.tasks.length === 0 ? <Empty text="Henüz görev yok. Kayıt masası, ikram, ses sistemi gibi işleri buradan dağıt." /> : (
              <ul className="ops-tasks">
                {b.tasks.map((t) => (
                  <li key={t.id} className={`ops-tasks__item${t.status === "done" ? " is-done" : ""}`}>
                    <div className="ops-ws__head">
                      <strong>{t.title}</strong>
                      <span className={`badge ${STATUS_BADGE[t.status]}`}>{STATUS_LABEL[t.status]}</span>
                    </div>
                    <p className="field__help">{t.assignee ?? "Atanmadı"}{t.dueAt && ` · son: ${when(t.dueAt)}`}</p>
                    {t.note && <p className="ops-tasks__note">{t.note}</p>}
                    {!ro && (
                      <div className="slot__actions">
                        {(["todo", "doing", "done"] as const).filter((x) => x !== t.status).map((x) => (
                          <ActionForm key={x} action={setStaffTaskStatusAction} hidden={{ ...hid, taskId: t.id, status: x }} className="inline-form">
                            <SubmitButton variant="secondary" pendingText="…">{STATUS_LABEL[x]}</SubmitButton>
                          </ActionForm>
                        ))}
                        <ActionForm action={deleteStaffTaskAction} hidden={{ ...hid, taskId: t.id }} className="inline-form">
                          <SubmitButton variant="danger" pendingText="…">Sil</SubmitButton>
                        </ActionForm>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </HudCard>
          {!ro && (
            <HudCard title="Görev ekle">
              <ActionForm action={createStaffTaskAction} hidden={hid}>
                <Field name="title" label="Görev" maxLength={120} autoComplete="off" />
                <SelectField name="assigneeId" label="Kime" required={false} defaultValue="" options={staffOpts} />
                <Field name="dueAt" label="Son tarih" type="datetime-local" required={false} help="Türkiye saati." />
                <TextAreaField name="note" label="Not" required={false} maxLength={500} />
                <SubmitButton pendingText="Ekleniyor…">Ekle</SubmitButton>
              </ActionForm>
            </HudCard>
          )}
        </div>
      </section>

      {/* ── Depolama ── */}
      <section id="depolama" aria-labelledby="op-st" className="budget__section">
        <h2 id="op-st" className="section-title">Depolama ve saklama</h2>
        <div className="budget__split">
          <HudCard title="Kullanım">
            <dl className="budget__dl">
              <div><dt>Transkriptler</dt><dd>{mb(b.usage.totals.transcripts)}</dd></div>
              <div><dt>Medya duvarı</dt><dd>{mb(b.usage.totals.media)}</dd></div>
              <div><dt>Oyunlar (sürümler, görseller)</dt><dd>{mb(b.usage.totals.games)}</dd></div>
            </dl>
            {b.usage.teams.length > 0 && (
              <>
                <p className="hud-title budget__sub">Takım başı oyun kotası ({q.gameQuotaMb} MB)</p>
                {b.usage.teams.map((t) => <ProgressBar key={t.id} label={t.name} value={Math.min(t.percent, 100)} max={100} />)}
              </>
            )}
          </HudCard>
          <HudCard title="Politika" badge={<Link className="badge badge--cyan" href={`/yonetim/etkinlikler/${id}/ayarlar?sekme=depolama`}>Değiştir</Link>}>
            <ul className="ops-policy">
              <li>Kişi başı medya kotası: <strong>{q.mediaQuotaMb} MB</strong></li>
              <li>Takım başı oyun kotası: <strong>{q.gameQuotaMb} MB</strong></li>
              <li>Transkriptler jam bitiminden <strong>{q.transcriptRetentionDays} gün</strong> sonra silinir.</li>
              <li>Reddedilen ya da gizlenen medya <strong>{q.mediaRetentionDays} gün</strong> sonra silinir.</li>
            </ul>
            <p className="field__help">Silme işi zamanlayıcıyla kendiliğinden çalışır ve denetim kaydına yalnızca sayı yazar. Ayrıntı: <Link href="/veri-politikasi">veri saklama politikası</Link>.</p>
          </HudCard>
        </div>
      </section>
    </div>
  );
}
