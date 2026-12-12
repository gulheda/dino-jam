import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PanelBar } from "@/components/auth/PanelBar";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { formatTl } from "@/server/services/payouts";
import { crossYearReport } from "@/server/services/reports";

export const metadata: Metadata = { title: "Yıllar arası raporlar" };
export const dynamic = "force-dynamic";

const pct = (a: number, b: number) => (b > 0 ? `%${Math.round((a / b) * 100)}` : "—");

/** SCR-20 yıllar arası karşılaştırma (FR-19.1): yönetilen her etkinlik bir satır. */
export default async function CrossYearPage() {
  const s = await requireUser("/yonetim/raporlar");
  if (!s.actor.roles.some((r) => r.role === "organizer" || r.role === "admin")) notFound();
  const list = await crossYearReport(await getDb(), s.actor);
  return (
    <>
      <TopBar />
      <main id="icerik" className="panel">
        <PanelBar s={s} />
        <div className="container panel__body">
          <p className="eyebrow"><Link href="/yonetim/etkinlikler">Etkinlikler</Link> / SCR-20 · Kontrol odası</p>
          <div className="report__head">
            <h1 className="section-title">Yıllar arası raporlar</h1>
            {list.length > 0 && (
              <nav className="report__export" aria-label="Raporu indir">
                <a className="pixel-btn pixel-btn--secondary" href="/api/raporlar?format=xlsx" download>Excel</a>
                <a className="pixel-btn pixel-btn--secondary" href="/api/raporlar?format=csv" download>CSV</a>
                <a className="pixel-btn pixel-btn--secondary" href="/api/raporlar?format=pdf" download>PDF</a>
              </nav>
            )}
          </div>
          {list.length === 0 ? (
            <div className="empty"><Dino pose="look" size={112} label="Etrafa bakan Dino" /><p>Yönettiğin bir etkinlik yok.</p></div>
          ) : (
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Yıllar arası karşılaştırma">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Yıl</th><th scope="col">Etkinlik</th><th scope="col" className="num">Başvuru</th><th scope="col" className="num">Onaylanan</th>
                    <th scope="col" className="num">Devam</th><th scope="col" className="num">Takım</th><th scope="col" className="num">Oyun</th>
                    <th scope="col" className="num">Jüri</th><th scope="col" className="num">Hakediş</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={r.event.id}>
                      <td>{r.event.year}</td>
                      <td><Link href={`/yonetim/etkinlikler/${r.event.id}/raporlar`}>{r.event.name}</Link> <StatusBadge status={r.event.status} /></td>
                      <td className="num">{r.applications.total}</td><td className="num">{r.applications.confirmed}</td>
                      <td className="num">{r.attendance.average === null ? "—" : `%${r.attendance.average}`}</td>
                      <td className="num">{r.submissions.teams}</td><td className="num">{r.submissions.submitted}</td>
                      <td className="num">{pct(r.jury.submitted, r.jury.expected)}</td>
                      <td className="num">{formatTl(r.budget.totalKurus)} TL</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
