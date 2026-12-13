import type { Metadata } from "next";
import Link from "next/link";
import { Dino } from "@/components/ui/Dino";
import { HudCard } from "@/components/ui/HudCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { APP_STATUS } from "@/lib/application-status";
import { formatTl } from "@/server/services/payouts";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { eventReport } from "@/server/services/reports";

export const metadata: Metadata = { title: "Raporlar" };
export const dynamic = "force-dynamic";

const tl = (k: number) => `${formatTl(k)} TL`;
const hours = (m: number) => `${(Math.round(m / 6) / 10).toLocaleString("tr-TR")} sa`;

function Empty({ text }: { text: string }) {
  return <div className="report__empty"><Dino pose="look" size={56} label="Etrafa bakan Dino" /><p>{text}</p></div>;
}

/** SCR-20: kontrol odası istatistikleri (FR-19.1). Yalnızca toplu sayılar; kişi listeleri ilgili sekmelerde. */
export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser(`/yonetim/etkinlikler/${id}/raporlar`);
  const r = await orNotFound(eventReport(await getDb(), s.actor, id));
  const a = r.applications;
  const maxStatus = Math.max(1, ...Object.values(a.byStatus));
  const juryPct = r.jury.expected > 0 ? Math.round((r.jury.submitted / r.jury.expected) * 100) : null;
  const kpis: [string, string][] = [
    ["Başvuru / kontenjan", `${a.total} / ${a.quota}`],
    ["Onaylanan katılımcı", String(a.confirmed)],
    ["Ortalama devam", r.attendance.average === null ? "—" : `%${r.attendance.average}`],
    ["Teslim edilen oyun", String(r.submissions.submitted)],
    ["Jüri ilerlemesi", juryPct === null ? "—" : `%${juryPct}`],
    ["Bakiye", tl(r.budget.balanceKurus)],
  ];
  const href = (f: string) => `/api/etkinlikler/${id}/rapor?format=${f}`;
  return (
    <div className="report">
      <div className="report__head">
        <p className="eyebrow">SCR-20 · Kontrol odası istatistikleri</p>
        <nav className="report__export" aria-label="Raporu indir">
          <a className="pixel-btn pixel-btn--secondary" href={href("xlsx")} download>Excel</a>
          <a className="pixel-btn pixel-btn--secondary" href={href("csv")} download>CSV</a>
          <a className="pixel-btn pixel-btn--secondary" href={href("pdf")} download>PDF</a>
        </nav>
      </div>

      <dl className="report__kpis">
        {kpis.map(([k, v]) => <div key={k} className="hud-card chamfer"><dt>{k}</dt><dd className="stat">{v}</dd></div>)}
      </dl>

      <div className="report__grid">
        <HudCard title="Başvuru">
          {a.total === 0 ? <Empty text="Henüz başvuru yok." /> : (
            <>
              <div className="report__bars" aria-label="Duruma göre başvurular">
                {Object.entries(a.byStatus).map(([k, v]) => <ProgressBar key={k} label={APP_STATUS[k]?.[1] ?? k} value={v} max={maxStatus} />)}
              </div>
              <h4 className="report__sub">Fakülte</h4>
              <dl className="report__list">{a.byFaculty.map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.n}</dd></div>)}</dl>
              <h4 className="report__sub">Sınıf</h4>
              <dl className="report__list">{a.byClassYear.map((c) => <div key={c.label}><dt>{c.label}</dt><dd>{c.n}</dd></div>)}</dl>
            </>
          )}
        </HudCard>

        <HudCard title="Devam">
          {r.attendance.sessions === 0 ? <Empty text="Henüz eğitim oturumu yok." /> : (
            <>
              <ProgressBar label="Biten oturum" value={r.attendance.ended} max={r.attendance.sessions} />
              <dl className="report__list">
                <div><dt>Ortalama devam</dt><dd>{r.attendance.average === null ? "—" : `%${r.attendance.average}`}</dd></div>
                <div><dt>Devam eşiği</dt><dd>%{r.attendance.threshold}</dd></div>
                <div><dt>Katılımcı</dt><dd>{r.attendance.participants}</dd></div>
                <div><dt>Eşik altında</dt><dd className={r.attendance.belowThreshold ? "report__warn" : undefined}>{r.attendance.belowThreshold}</dd></div>
              </dl>
            </>
          )}
        </HudCard>

        <HudCard title="Teslim">
          {r.submissions.teams === 0 ? <Empty text="Henüz takım kurulmadı." /> : (
            <>
              <ProgressBar label="Teslim eden takım" value={r.submissions.submitted} max={r.submissions.teams} />
              <ProgressBar label="Yayındaki oyun" value={r.submissions.published} max={Math.max(1, r.submissions.submitted)} />
            </>
          )}
        </HudCard>

        <HudCard title="Jüri">
          {r.jury.expected === 0 ? <Empty text="Puanlanacak oyun ya da jüri yok." /> : (
            <>
              <ProgressBar label="Gönderilen puan formu" value={r.jury.submitted} max={r.jury.expected} />
              <dl className="report__list">
                <div><dt>Jüri üyesi</dt><dd>{r.jury.jurors}</dd></div>
                <div><dt>Sonuçlar</dt><dd>{r.jury.revealed ? "Açıklandı" : "Açıklanmadı"}</dd></div>
              </dl>
            </>
          )}
        </HudCard>

        <HudCard title="Bütçe" badge={<Link className="badge badge--cyan" href={`/yonetim/etkinlikler/${id}/butce`}>Ayrıntı</Link>}>
          {r.budget.incomeKurus === 0 && r.budget.expenseKurus === 0 ? <Empty text="Henüz gelir ya da gider yok." /> : (
            <dl className="report__list">
              <div><dt>Toplam gelir</dt><dd>{tl(r.budget.incomeKurus)}</dd></div>
              <div><dt>Toplam gider</dt><dd>{tl(r.budget.expenseKurus)}</dd></div>
              <div><dt>Bakiye</dt><dd>{tl(r.budget.balanceKurus)}</dd></div>
              {r.budget.perParticipantKurus !== null && <div><dt>Katılımcı başına</dt><dd>{tl(r.budget.perParticipantKurus)}</dd></div>}
              {r.budget.costLines.slice(0, 4).map((l) => <div key={l.key}><dt>{l.label}</dt><dd>{tl(l.kurus)}</dd></div>)}
            </dl>
          )}
        </HudCard>

        <HudCard title="Eğitmen hakedişi">
          {r.budget.totalKurus === 0 && r.budget.pendingMinutes === 0 ? <Empty text="Henüz hakediş yok." /> : (
            <>
              <ProgressBar label="Ödenen / toplam (TL)" value={Math.round(r.budget.paidKurus / 100)} max={Math.max(1, Math.round(r.budget.totalKurus / 100))} />
              <dl className="report__list">
                <div><dt>Ödenen</dt><dd>{tl(r.budget.paidKurus)}</dd></div>
                <div><dt>Ödenecek</dt><dd>{tl(r.budget.approvedKurus)}</dd></div>
                <div><dt>Onaylı süre</dt><dd>{hours(r.budget.approvedMinutes)}</dd></div>
                <div><dt>Onay bekleyen süre</dt><dd>{hours(r.budget.pendingMinutes)}</dd></div>
                <div><dt>Eğitmen</dt><dd>{r.budget.instructors}</dd></div>
              </dl>
            </>
          )}
        </HudCard>
      </div>
    </div>
  );
}
