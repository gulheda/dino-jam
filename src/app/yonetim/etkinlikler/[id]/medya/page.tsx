import type { Metadata } from "next";
import Link from "next/link";
import { moderateAction } from "@/app/actions/media";
import { MediaThumb } from "@/components/media/MediaThumb";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, Field, SubmitButton } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { moderationQueue } from "@/server/services/media";
import { VISIBILITY_LABEL } from "@/server/services/media.schema";

export const metadata: Metadata = { title: "Medya moderasyonu" };
export const dynamic = "force-dynamic";

type Item = Awaited<ReturnType<typeof moderationQueue>>["pending"][number];
const when = (d: Date) => d.toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" });
const size = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} MB`);
const STATUS: Record<Item["status"], [string, string]> = {
  pending: ["BEKLİYOR", "badge--muted"], approved: ["DUVARDA", "badge--neon"], rejected: ["REDDEDİLDİ", "badge--brick"], hidden: ["GİZLİ", "badge--brick"],
};

function Decide({ eventId, m }: { eventId: string; m: Item }) {
  return (
    <ActionForm action={moderateAction} hidden={{ eventId, mediaId: m.id }} className="form mod__form">
      <Field name="reason" label="Gerekçe" required={false} maxLength={300} help="Reddetme ve gizlemede zorunlu; yükleyen görür." />
      <div className="mod__actions">
        {(m.status !== "approved" || m.reports > 0) && <SubmitButton name="decision" value="approve" pendingText="…">{m.status === "approved" ? "Şikâyeti kapat, duvarda kalsın" : "Onayla"}</SubmitButton>}
        {m.status === "pending" && <SubmitButton name="decision" value="reject" variant="secondary" pendingText="…">Reddet</SubmitButton>}
        {m.status !== "hidden" && m.status !== "pending" && <SubmitButton name="decision" value="hide" variant="danger" pendingText="…">Gizle</SubmitButton>}
      </div>
    </ActionForm>
  );
}

function Row({ eventId, m }: { eventId: string; m: Item }) {
  const [label, tone] = STATUS[m.status];
  return (
    <li className="mod__item">
      <Link href={`/medya/${m.id}`} className="mod__thumb" aria-label="Paylaşımı aç"><MediaThumb id={m.id} kind={m.kind} caption={m.caption} /></Link>
      <div className="mod__body">
        <p><span className={`badge ${tone}`}>{label}</span> {m.reports > 0 && <span className="badge badge--brick">{m.reports} ŞİKÂYET</span>}</p>
        <p>{m.caption || <em>Açıklama yok</em>}</p>
        <p className="archive__meta">{m.uploader} · {when(m.createdAt)} · {m.kind === "video" ? "Video" : "Fotoğraf"} · {size(m.sizeBytes)}{m.album ? ` · ${m.album}` : ""} · {VISIBILITY_LABEL[m.visibility]}</p>
        {m.reason && <p className="archive__meta">Gerekçe: {m.reason}</p>}
        {m.reportReasons.length > 0 && <ul className="mod__reasons">{m.reportReasons.map((r, i) => <li key={i}>“{r}”</li>)}</ul>}
        {m.status === "pending" || m.reports > 0 ? <Decide eventId={eventId} m={m} /> : (
          <details className="mod__change"><summary>Kararı değiştir</summary><Decide eventId={eventId} m={m} /></details>
        )}
      </div>
    </li>
  );
}

/** Medya moderasyonu (FR-15.1): onay kuyruğu, şikâyetler, son kararlar. */
export default async function MediaModerationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser(`/yonetim/etkinlikler/${id}/medya`);
  const q = await orNotFound(moderationQueue(await getDb(), s.actor, id));
  return (
    <div className="mod">
      <p className="eyebrow">SCR-17 · Medya moderasyonu</p>
      <div className="stat-row">
        <HudCard title="Bekleyen"><p className="stat">{q.counts.pending}</p></HudCard>
        <HudCard title="Duvarda"><p className="stat">{q.counts.approved}</p></HudCard>
        <HudCard title="Şikâyetli"><p className="stat">{q.flagged.length}</p></HudCard>
        <HudCard title="Reddedilen / gizli"><p className="stat">{q.counts.rejected + q.counts.hidden}</p></HudCard>
      </div>
      <p><Link className="pixel-btn pixel-btn--secondary" href="/medya/canli">Canlı duvarı aç</Link></p>

      <HudCard title="Şikâyet edilenler" badge={q.flagged.length ? <span className="badge badge--brick">{q.flagged.length}</span> : undefined}>
        {q.flagged.length === 0 ? <p className="archive__meta">Açık şikâyet yok.</p> : <ul className="mod__list">{q.flagged.map((m) => <Row key={m.id} eventId={id} m={m} />)}</ul>}
      </HudCard>

      <HudCard title="Onay bekleyenler" active={q.pending.length > 0} badge={<span className="badge badge--cyan">{q.pending.length}</span>}>
        {q.pending.length === 0 ? (
          <div className="player__empty"><Dino pose="look" size={56} label="Etrafa bakan Dino" /><p>Kuyruk boş. Yeni paylaşımlar burada onay bekler.</p></div>
        ) : <ul className="mod__list">{q.pending.map((m) => <Row key={m.id} eventId={id} m={m} />)}</ul>}
      </HudCard>

      <HudCard title="Son kararlar">
        {q.decided.length === 0 ? <p className="archive__meta">Henüz karar yok.</p> : <ul className="mod__list">{q.decided.map((m) => <Row key={m.id} eventId={id} m={m} />)}</ul>}
      </HudCard>
    </div>
  );
}
