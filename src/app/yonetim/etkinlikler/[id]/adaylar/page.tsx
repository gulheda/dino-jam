import type { Metadata } from "next";
import Link from "next/link";
import { refreshGithubAction } from "@/app/actions/review";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, SubmitButton } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { APP_STATUS } from "@/lib/application-status";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { getEventSettings } from "@/server/services/event-settings";
import { buildShortlist, listCandidates, type CandidateFilter, type GithubState } from "@/server/services/review";
import { CATEGORY_LABEL, formatGpa } from "@/server/services/application.schema";

export const metadata: Metadata = { title: "Aday değerlendirme" };
export const dynamic = "force-dynamic";

const GH: Record<GithubState, string> = { none: "—", pending: "sırada", retrying: "alınamadı, yeniden denenecek", failed: "alınamadı", ok: "" };
const fmt = (n: number | null) => (n === null ? "—" : n.toString().replace(".", ","));

export default async function CandidatesPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ fakulte?: string; sinif?: string; durum?: string; oncelik?: string; sirala?: string; kategori?: string; agno?: string }>;
}) {
  const { id } = await params;
  const q = await searchParams;
  const s = await requireUser(`/yonetim/etkinlikler/${id}/adaylar`);
  const db = await getDb();
  const filter: CandidateFilter = {
    faculty: q.fakulte || undefined, classYear: Number(q.sinif) || undefined, status: q.durum || undefined,
    priorityOnly: q.oncelik === "1", sort: q.sirala === "puan" ? "score" : q.sirala === "tarih" ? "date" : q.sirala === "agno" ? "gpa" : "total",
    category: q.kategori === "programmer" || q.kategori === "designer" ? q.kategori : undefined,
    minGpaCenti: q.agno && Number.isFinite(Number(q.agno.replace(",", "."))) ? Math.round(Number(q.agno.replace(",", ".")) * 100) : undefined,
  };
  const [rows, all, shortlist, settings] = await Promise.all([
    orNotFound(listCandidates(db, s.actor, id, filter)), listCandidates(db, s.actor, id),
    buildShortlist(db, s.actor, id), getEventSettings(db, id),
  ]);
  const faculties = [...new Set(all.map((c) => c.faculty))].sort((a, b) => a.localeCompare(b, "tr"));
  const listOf = new Map([...shortlist.primary.map((c) => [c.id, "ASİL"] as const), ...shortlist.waitlist.map((c) => [c.id, "YEDEK"] as const)]);
  const filtered = Object.values(q).some(Boolean);

  return (
    <div className="candidates">
      <div className="stat-row">
        <HudCard title="Başvuru"><p className="stat">{all.length}</p></HudCard>
        <HudCard title="Değerlendirilen"><p className="stat">{all.filter((c) => c.reviewCount > 0).length}</p></HudCard>
        <HudCard title="Kontenjan"><p className="stat">{shortlist.quota}</p>{shortlist.programmerQuota !== null && <p className="field__help">{shortlist.programmerQuota} programcı · {shortlist.designerQuota} tasarımcı</p>}</HudCard>
        <HudCard title="Yedek"><p className="stat">{shortlist.waitlistSize}</p></HudCard>
      </div>

      <div className="candidates__tools">
        <form className="filters" method="get" aria-label="Aday filtresi">
          <label className="field"><span className="field__label">Fakülte</span>
            <select name="fakulte" defaultValue={q.fakulte ?? ""} className="field__input"><option value="">Tümü</option>{faculties.map((f) => <option key={f}>{f}</option>)}</select></label>
          <label className="field"><span className="field__label">Sınıf</span>
            <select name="sinif" defaultValue={q.sinif ?? ""} className="field__input"><option value="">Tümü</option>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}. sınıf</option>)}</select></label>
          <label className="field"><span className="field__label">Durum</span>
            <select name="durum" defaultValue={q.durum ?? ""} className="field__input"><option value="">Tümü</option>{Object.entries(APP_STATUS).map(([k, [, l]]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="field"><span className="field__label">Kategori</span>
            <select name="kategori" defaultValue={q.kategori ?? ""} className="field__input"><option value="">Tümü</option><option value="programmer">Programcı</option><option value="designer">Tasarımcı</option></select></label>
          <label className="field"><span className="field__label">En düşük AGNO</span>
            <input name="agno" defaultValue={q.agno ?? ""} inputMode="decimal" pattern="[0-4]([.,][0-9]{1,2})?" placeholder="ör. 2,50" className="field__input" /></label>
          <label className="field"><span className="field__label">Sırala</span>
            <select name="sirala" defaultValue={q.sirala ?? ""} className="field__input"><option value="">Toplam puan</option><option value="puan">Değerlendirme puanı</option><option value="agno">AGNO</option><option value="tarih">Başvuru sırası</option></select></label>
          <label className="check filters__check"><input type="checkbox" name="oncelik" value="1" defaultChecked={q.oncelik === "1"} /> Yalnızca öncelikli</label>
          <button className="pixel-btn pixel-btn--secondary" type="submit">Filtrele</button>
          {filtered && <Link href="?" className="filters__clear">Temizle</Link>}
        </form>
        <div className="candidates__actions">
          <a className="pixel-btn pixel-btn--primary" href={`/api/etkinlikler/${id}/aday-listesi`} download>Asil/yedek CSV (Excel)</a>
          <ActionForm action={refreshGithubAction} hidden={{ eventId: id }} className="inline-form"><SubmitButton variant="secondary" pendingText="Yenileniyor…">GitHub verilerini yenile</SubmitButton></ActionForm>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="empty"><Dino pose="look" size={112} label="Etrafa bakan Dino" /><p>{filtered ? "Bu filtreye uyan aday yok." : "Henüz başvuru yok."}</p></div>
      ) : (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Aday sıralaması">
          <table className="table leaderboard">
            <thead><tr><th scope="col">#</th><th scope="col">Aday</th><th scope="col">AGNO</th><th scope="col">Öncelik</th><th scope="col">GitHub</th><th scope="col">Puan</th><th scope="col">Toplam</th><th scope="col">Durum</th><th scope="col"><span className="sr-only">Eylem</span></th></tr></thead>
            <tbody>
              {rows.map((c, i) => {
                const [b, l] = APP_STATUS[c.status] ?? ["pending", c.status];
                return (
                  <tr key={c.id} className={filter.sort === "total" && i < 3 && c.total !== null && !filtered ? "is-top" : ""}>
                    <td className="font-mono leaderboard__rank">{filter.sort === "date" ? "·" : i + 1}</td>
                    <td><strong>{c.fullName}</strong><br /><span className="field__help">{CATEGORY_LABEL[c.category]} · {c.department} · {c.classYear}. sınıf</span>{!c.verified && <><br /><span className="badge badge--muted">{!c.emailVerifiedAt ? "E-POSTA DOĞRULANMADI" : "ÖĞRENCİLİK ONAYI BEKLİYOR"}</span></>}{listOf.get(c.id) && <><br /><span className={`badge ${listOf.get(c.id) === "ASİL" ? "badge--neon" : "badge--cyan"}`}>{listOf.get(c.id)}</span></>}</td>
                    <td className="font-mono">{formatGpa(c.gpaCenti)}</td>
                    <td>{c.gpaPoints > 0 && <span className="badge badge--neon">AGNO +{fmt(c.gpaPoints)}</span>} {c.githubPoints > 0 && <span className="badge badge--neon">GITHUB +{fmt(c.githubPoints)}</span>} {c.classPriority && settings.selection.classYearBonus > 0 && <span className="badge badge--cyan">{c.classYear}. SINIF +{settings.selection.classYearBonus}</span>} {c.previousRejection && <span className="badge badge--brick">ÖNCEKİ RET +{settings.selection.previousRejectBonus}</span>}{c.bonus === 0 && "—"}</td>
                    <td>{c.github ? <span className="font-mono">{c.github.publicRepos} repo · {c.github.contributionsLastYear ?? "?"} katkı</span> : <span className="field__help">{GH[c.githubState]}</span>}</td>
                    <td className="font-mono">{fmt(c.score)} <span className="field__help">({c.reviewCount})</span></td>
                    <td className="font-mono leaderboard__total">{fmt(c.total)}</td>
                    <td><StatusBadge status={b} label={l} /></td>
                    <td><Link className="pixel-btn pixel-btn--secondary table__btn" href={`adaylar/${c.id}`}>İncele</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {shortlist.unreviewed > 0 && <p className="field__help">{shortlist.unreviewed} aday henüz puanlanmadı; asil/yedek listesine yalnızca puanlanan adaylar girer.</p>}
      {shortlist.unverified > 0 && <p className="field__help">{shortlist.unverified} puanlanmış adayın e-postası ya da öğrenciliği doğrulanmadı; doğrulanmadan listeye girmez ve kabul edilemez.</p>}
    </div>
  );
}
