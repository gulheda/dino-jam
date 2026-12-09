import type { Metadata } from "next";
import Link from "next/link";
import { approveWorkAction, correctMinutesAction, markPaidAction, recordWorkAction, removeRateAction, setRateAction } from "@/app/actions/payouts";
import { ActionForm, Field, SelectField, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { shortDate } from "@/lib/format";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { listSessions } from "@/server/services/attendance";
import { getEventSettings } from "@/server/services/event-settings";
import { formatTl, listPayouts, listRates } from "@/server/services/payouts";

export const metadata: Metadata = { title: "Hakediş" };
export const dynamic = "force-dynamic";

const ROLE = { instructor: "Eğitmen", assistant_instructor: "Yardımcı" } as const;
const STATUS = { pending: ["badge--cyan", "BEKLİYOR"], approved: ["badge--neon", "ONAYLI"], paid: ["badge--muted", "ÖDENDİ"] } as const;
const tl = (k: number) => `${formatTl(k)} TL`;

export default async function PayoutsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser(`/yonetim/etkinlikler/${id}/hakedis`);
  const db = await getDb();
  const { lines, totals, summary } = await orNotFound(listPayouts(db, s.actor, id));
  const [rates, sessions, settings] = await Promise.all([listRates(db, s.actor, id), listSessions(db, s.actor, id), getEventSettings(db, id)]);
  const now = new Date();
  const sessionOpts = sessions.map((x) => [x.id, `${x.title} · ${shortDate(x.startsAt)}`] as [string, string]);
  const endedOpts = sessions.filter((x) => x.endsAt <= now).map((x) => [x.id, `${x.title} · ${shortDate(x.startsAt)}`] as [string, string]);
  const hid = (extra: Record<string, string>) => ({ eventId: id, ...extra });

  return (
    <div className="payouts">
      <div className="stat-row">
        <HudCard title="Bekleyen (tahmini)"><p className="stat stat--money">{tl(summary.pendingKurus)}</p></HudCard>
        <HudCard title="Onaylı"><p className="stat stat--money">{tl(summary.approvedKurus)}</p></HudCard>
        <HudCard title="Ödenen"><p className="stat stat--money">{tl(summary.paidKurus)}</p></HudCard>
      </div>

      <section aria-labelledby="sure">
        <h2 id="sure" className="hud-title">Süre kayıtları</h2>
        {lines.length === 0 ? <p className="field__help">Henüz biten oturum yok. Oturum bitince eğitmenin süresi burada onay bekler.</p> : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Süre kayıtları">
            <table className="table money-table">
              <thead><tr><th scope="col">Oturum</th><th scope="col">Kişi</th><th scope="col" className="num">Plan / gerçek (dk)</th><th scope="col" className="num">Saat ücreti</th><th scope="col" className="num">Tutar</th><th scope="col">Durum</th><th scope="col"><span className="sr-only">Eylem</span></th></tr></thead>
              <tbody>
                {lines.flatMap((l) => {
                  const [cls, lab] = STATUS[l.status];
                  const who = `${l.fullName}, ${l.sessionTitle}`;
                  return [
                    <tr key={l.workLogId}>
                      <td><strong>{l.sessionTitle}</strong><br /><span className="field__help">{shortDate(l.startsAt)}</span></td>
                      <td>{l.fullName}<br /><span className="field__help">{ROLE[l.role]}</span></td>
                      <td className="num font-mono">{l.plannedMinutes} / {l.minutes}</td>
                      <td className="num font-mono">{tl(l.hourlyKurus)}</td>
                      <td className="num font-mono">{tl(l.amountKurus)}</td>
                      <td><span className={`badge ${cls}`}>{lab}</span></td>
                      <td><div className="payouts__actions">
                        {l.status === "pending" && <ActionForm action={approveWorkAction} hidden={hid({ workLogId: l.workLogId })} className="inline-form"><SubmitButton pendingText="…">Onayla<span className="sr-only">: {who}</span></SubmitButton></ActionForm>}
                        {l.status === "approved" && l.payoutId && <ActionForm action={markPaidAction} hidden={hid({ payoutId: l.payoutId })} className="inline-form"><SubmitButton variant="secondary" pendingText="…">Ödendi<span className="sr-only">: {who}</span></SubmitButton></ActionForm>}
                        <details className="payouts__fix">
                          <summary>{l.status === "pending" ? "Düzelt" : "Düzeltme ekle"}<span className="sr-only">: {who}</span></summary>
                          <ActionForm action={correctMinutesAction} hidden={hid({ workLogId: l.workLogId })} className="form">
                            <Field name="minutes" label="Gerçekleşen dakika" type="number" inputMode="numeric" min={0} max={1440} defaultValue={String(l.status === "pending" ? l.minutes : l.minutes + l.corrections.reduce((a, c) => a + c.minutes, 0))} />
                            <TextAreaField name="reason" label="Gerekçe" maxLength={300} help={l.status === "pending" ? "Denetim kaydına yazılır." : "Onaylı tutar değişmez; fark yeni satır olarak eklenir."} />
                            <SubmitButton variant="secondary" pendingText="Kaydediliyor…">Kaydet</SubmitButton>
                          </ActionForm>
                        </details>
                      </div></td>
                    </tr>,
                    ...l.corrections.map((c) => (
                      <tr key={c.id} className="is-correction">
                        <td colSpan={2}><span className="badge badge--brick">DÜZELTME</span> <span className="field__help">{c.reason}</span></td>
                        <td className="num font-mono">{c.minutes > 0 ? `+${c.minutes}` : c.minutes}</td>
                        <td className="num font-mono">{tl(l.hourlyKurus)}</td>
                        <td className="num font-mono">{tl(c.amountKurus)}</td>
                        <td><span className={`badge ${STATUS[c.status][0]}`}>{STATUS[c.status][1]}</span></td>
                        <td><div className="payouts__actions">{c.status === "approved" && <ActionForm action={markPaidAction} hidden={hid({ payoutId: c.id })} className="inline-form"><SubmitButton variant="secondary" pendingText="…">Ödendi<span className="sr-only">: düzeltme, {who}</span></SubmitButton></ActionForm>}</div></td>
                      </tr>
                    )),
                  ];
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="payouts__grid">
        <HudCard title="Tarifeler">
          <p className="field__help">Varsayılan saat ücreti: eğitmen <strong>{settings.payouts.instructorHourly} TL</strong>, yardımcı eğitmen <strong>{settings.payouts.assistantHourly} TL</strong> (<Link href={`/yonetim/etkinlikler/${id}/ayarlar?sekme=ucret`}>Yapılandırma merkezi</Link>). Öncelik: oturum + kişi › oturum › kişi › varsayılan.</p>
          {rates.length > 0 && (
            <ul className="rate-list">
              {rates.map((r) => (
                <li key={r.id}>
                  <span>{[r.fullName, r.sessionTitle].filter(Boolean).join(" · ")}</span>
                  <span className="font-mono">{tl(r.hourlyKurus)}/saat</span>
                  <ActionForm action={removeRateAction} hidden={hid({ rateId: r.id })} className="inline-form"><SubmitButton variant="secondary" pendingText="…">Sil<span className="sr-only">: {r.fullName ?? r.sessionTitle} tarifesi</span></SubmitButton></ActionForm>
                </li>
              ))}
            </ul>
          )}
          <ActionForm action={setRateAction} hidden={hid({})} className="form">
            <Field name="email" label="Kişi e-postası" type="email" required={false} />
            <SelectField name="sessionId" label="Oturum" options={sessionOpts} required={false} />
            <Field name="hourly" label="Saat ücreti (TL)" inputMode="numeric" help="Örn. 850 ya da 850,50" />
            <SubmitButton variant="secondary" pendingText="Kaydediliyor…">Tarifeyi kaydet</SubmitButton>
          </ActionForm>
        </HudCard>
        <HudCard title="Ek eğitmen süresi">
          <p className="field__help">Oturumun eğitmeni otomatik eklenir. Yardımcı eğitmen ya da ikinci eğitmen için süre gir.</p>
          {endedOpts.length === 0 ? <p className="field__help">Biten oturum yok.</p> : (
            <ActionForm action={recordWorkAction} hidden={hid({})} className="form">
              <SelectField name="sessionId" label="Oturum" options={endedOpts} />
              <Field name="email" label="Kişi e-postası" type="email" />
              <Field name="minutes" label="Dakika" type="number" inputMode="numeric" min={1} max={1440} />
              <SubmitButton variant="secondary" pendingText="Ekleniyor…">Süre ekle</SubmitButton>
            </ActionForm>
          )}
        </HudCard>
      </div>

      <section aria-labelledby="kisi">
        <div className="payouts__head"><h2 id="kisi" className="hud-title">Kişi toplamları</h2><a className="pixel-btn pixel-btn--secondary table__btn" href={`/api/etkinlikler/${id}/hakedis`} download>CSV indir (Excel)</a></div>
        {totals.length === 0 ? <p className="field__help">Henüz kayıt yok.</p> : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Kişi toplamları">
            <table className="table money-table">
              <thead><tr><th scope="col">Kişi</th><th scope="col" className="num">Bekleyen</th><th scope="col" className="num">Onaylı</th><th scope="col" className="num">Ödenen</th></tr></thead>
              <tbody>{totals.map((t) => <tr key={t.userId}><td>{t.fullName}</td><td className="num font-mono">{tl(t.pendingKurus)}</td><td className="num font-mono">{tl(t.approvedKurus)}</td><td className="num font-mono">{tl(t.paidKurus)}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
