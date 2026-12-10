import type { Metadata } from "next";
import Link from "next/link";
import { addAwardAction, deleteAwardAction, setResultsScheduleAction } from "@/app/actions/jury";
import { DateTimeField } from "@/components/admin/ListEditor";
import { ActionForm, Field, SelectField, SubmitButton } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { AWARD_KIND_LABEL, describeAward } from "@/lib/jury";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { getResultsPreview, juryProgress } from "@/server/services/jury";

export const metadata: Metadata = { title: "Jüri" };
export const dynamic = "force-dynamic";

const CELL = { none: ["—", "eksik"], draft: ["T", "taslak"], submitted: ["✓", "gönderildi"] } as const;
const fmt = (d: Date | null) => (d ? d.toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" }) : "—");

/** SCR-26: jüri ve kriter yönetimi, eksik takibi, ödüller, açıklama takvimi, önizleme. */
export default async function JuryAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser(`/yonetim/etkinlikler/${id}/juri`);
  const db = await getDb();
  const prog = await orNotFound(juryProgress(db, s.actor, id));
  const p = await getResultsPreview(db, s.actor, id);
  const now = new Date();
  const revealed = !!p.event.resultsRevealAt && now >= p.event.resultsRevealAt;
  const done = prog.total - prog.missing;
  return (
    <div className="teams">
      <div className="payouts__grid">
        <HudCard title="Kriterler" badge={<span className="badge badge--cyan">{p.tieBreak === "criteria" ? "EŞİTLİK: KRİTER SIRASI" : "EŞİTLİK: PAYLAŞ"}</span>}>
          <ul className="criteria-list">{p.criteria.map((c) => <li key={c.name}><span>{c.name}</span><strong>%{c.weight}</strong></li>)}</ul>
          <p className="field__help">Değiştirmek için <Link href={`/yonetim/etkinlikler/${id}/ayarlar?sekme=juri`}>Yapılandırma merkezi › Jüri</Link>. Jüri üyeleri <Link href="/yonetim/kullanicilar">Kullanıcılar</Link>'dan atanır.</p>
        </HudCard>
        <HudCard title="Takvim" badge={<span className={`badge ${revealed ? "badge--neon" : "badge--muted"}`}>{revealed ? "AÇIKLANDI" : "GİZLİ"}</span>}>
          <p>Sonuç açıklama: <strong>{fmt(p.event.resultsRevealAt)}</strong> · Oylama bitişi: <strong>{fmt(p.event.votingClosesAt)}</strong></p>
          <ActionForm action={setResultsScheduleAction} hidden={{ eventId: id }} disabled={revealed}>
            <DateTimeField name="resultsRevealAt" label="Sonuç açıklama zamanı" initial={p.event.resultsRevealAt?.toISOString() ?? null} help="Bu zamana kadar puanlar ve oylar kimseye gösterilmez." />
            <DateTimeField name="votingClosesAt" label="Halkın favorisi oylaması bitişi" initial={p.event.votingClosesAt?.toISOString() ?? null} help="Boşsa açıklamaya kadar sürer." />
            <SubmitButton pendingText="Kaydediliyor…">Takvimi kaydet</SubmitButton>
          </ActionForm>
          {!revealed && <p className="field__help"><Link href={`/sonuclar/${p.event.slug}`}>Sonuç sayfası</Link> açıklama anında kendiliğinden açılır.</p>}
        </HudCard>
      </div>

      <HudCard title="Eksik puanlar" badge={<span className={`badge ${prog.missing === 0 && prog.total > 0 ? "badge--neon" : "badge--brick"}`}>{prog.missing} EKSİK</span>}>
        <ProgressBar value={done} max={Math.max(1, prog.total)} label={`${done}/${prog.total} puan gönderildi`} />
        {prog.jurors.length === 0 || prog.games.length === 0 ? (
          <p>{prog.jurors.length === 0 ? "Bu etkinliğe atanmış jüri yok." : "Henüz kesinleşmiş oyun yok."}</p>
        ) : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Jüri puan matrisi">
            <table className="table jury-matrix">
              <thead><tr><th scope="col">Jüri</th>{prog.games.map((g) => <th key={g.gameId} scope="col" title={g.teamName}>{g.title}</th>)}<th scope="col">Gönderilen</th></tr></thead>
              <tbody>
                {prog.jurors.map((j) => (
                  <tr key={j.userId}>
                    <th scope="row">{j.fullName}</th>
                    {j.cells.map((c, i) => <td key={i} className={`jury-matrix__cell is-${c}`}><span aria-hidden="true">{CELL[c][0]}</span><span className="sr-only">{CELL[c][1]}</span></td>)}
                    <td>{j.submitted}/{prog.games.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </HudCard>

      <div className="payouts__grid">
        <HudCard title="Ödüller">
          {p.awards.length === 0 ? <p>Henüz ödül tanımlanmadı.</p> : (
            <ul className="award-admin">
              {p.awards.map((a) => (
                <li key={a.id}>
                  <div><strong>{a.name}</strong> <span className="badge badge--cyan">{AWARD_KIND_LABEL[a.kind]}</span><p className="field__help">{describeAward(a)} · Şu an: {a.winners.length ? a.winners.map((w) => w.title).join(", ") : "—"}</p></div>
                  {!revealed && <ActionForm action={deleteAwardAction} hidden={{ eventId: id, awardId: a.id }} className="inline-form"><SubmitButton variant="danger" pendingText="…">Sil</SubmitButton></ActionForm>}
                </li>
              ))}
            </ul>
          )}
          {!revealed && (
            <ActionForm action={addAwardAction} hidden={{ eventId: id }}>
              <Field name="name" label="Ödül adı" maxLength={60} autoComplete="off" />
              <SelectField name="kind" label="Tür" options={[["rank", "Sıralama (1., 2., 3.…)"], ["criterion", "Kriterde en iyi"], ["special", "Özel ödül (oyun seç)"], ["public", "Halkın favorisi"]]} />
              <Field name="rank" label="Sıra (sıralama için)" type="number" inputMode="numeric" min={1} max={10} required={false} />
              <SelectField name="criterion" label="Kriter (kriter ödülü için)" required={false} options={[["", "—"], ...p.criteria.map((c) => [c.name, c.name] as [string, string])]} />
              <SelectField name="gameId" label="Oyun (özel ödül için)" required={false} options={[["", "—"], ...p.ranking.map((r) => [r.gameId, `${r.title} · ${r.teamName}`] as [string, string])]} />
              <SubmitButton pendingText="Ekleniyor…">Ödül ekle</SubmitButton>
            </ActionForm>
          )}
        </HudCard>
        <HudCard title="Önizleme" badge={<span className="badge badge--muted">YALNIZCA SEN</span>}>
          {p.ranking.length === 0 ? <p>Sıralanacak oyun yok.</p> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th scope="col">Sıra</th><th scope="col">Oyun</th><th scope="col">Toplam</th><th scope="col">Jüri</th><th scope="col">Oy</th></tr></thead>
                <tbody>{p.ranking.map((r) => <tr key={r.gameId}><td>{r.place ?? "—"}</td><td>{r.title}<br /><small className="field__help">{r.teamName}</small></td><td>{r.total?.toFixed(2) ?? "—"}</td><td>{r.juryCount}</td><td>{r.votes}</td></tr>)}</tbody>
              </table>
            </div>
          )}
          <p className="field__help">Yalnızca gönderilmiş puanlar sayılır; taslaklar sayılmaz.</p>
        </HudCard>
      </div>
    </div>
  );
}
