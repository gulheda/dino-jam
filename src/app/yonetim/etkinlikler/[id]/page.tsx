import type { Metadata } from "next";
import {
  publishThemeAction, replaceFaqsAction, replaceStagesAction, republishThemeAction, setEventStatusAction, updateEventInfoAction,
} from "@/app/actions/events";
import { DateTimeField, ListEditor } from "@/components/admin/ListEditor";
import { ThemeEditor } from "@/components/admin/ThemeEditor";
import { ActionForm, Field, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { shortDate } from "@/lib/format";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { getEventForEdit, publishBlockers } from "@/server/services/event-admin";

export const metadata: Metadata = { title: "Etkinlik editörü" };
export const dynamic = "force-dynamic";

const iso = (d: Date | null) => d?.toISOString() ?? null;

export default async function EventEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser(`/yonetim/etkinlikler/${id}`);
  const db = await getDb();
  const { event, stages, faqs, themes, applicationCount, readOnly } = await orNotFound(getEventForEdit(db, s.actor, id));
  const blockers = event.status === "draft" ? await publishBlockers(db, event) : [];
  const current = themes.find((t) => t.id === event.currentThemeId);
  const hid = { eventId: id };

  return (
    <div className="editor">
      <nav className="editor__nav" aria-label="Editör bölümleri">
        {[["genel", "Genel"], ["durum", "Durum"], ["asamalar", "Aşamalar"], ["sss", "SSS"], ["tema", "Tema"]].map(([h, l]) => <a key={h} href={`#${h}`}>{l}</a>)}
      </nav>
      <div className="editor__sections">
        <section id="genel"><HudCard title="Genel">
          <ActionForm action={updateEventInfoAction} hidden={hid} disabled={readOnly} className="form form--row">
            <Field name="name" label="Ad" defaultValue={event.name} />
            <Field name="slug" label="Kısa ad (slug)" defaultValue={event.slug} help="Adres çubuğunda görünür" />
            <Field name="year" label="Yıl" type="number" defaultValue={String(event.year)} />
            <Field name="quota" label="Kontenjan" type="number" min={1} max={500} defaultValue={String(event.quota)} help="Toplam katılımcı" />
            <Field name="programmerQuota" label="Programcı kontenjanı" type="number" min={0} max={500} required={false} defaultValue={event.programmerQuota === null ? "" : String(event.programmerQuota)} help="Boşsa kategori ayrımı yok" />
            <Field name="designerQuota" label="Tasarımcı kontenjanı" type="number" min={0} max={500} required={false} defaultValue={event.designerQuota === null ? "" : String(event.designerQuota)} help="İkisinin toplamı kontenjana eşit" />
            <Field name="tagline" label="Slogan" required={false} defaultValue={event.tagline ?? ""} maxLength={160} />
            <Field name="location" label="Konum" required={false} defaultValue={event.location ?? ""} maxLength={160} help="Ör. Balıkesir Teknokent, Çağış Yerleşkesi" />
            <Field name="contactEmail" label="İletişim e-postası" type="email" required={false} defaultValue={event.contactEmail ?? ""} maxLength={120} help="Vitrinde görünür" />
            <TextAreaField name="rules" label="Kurallar" required={false} maxLength={4000} defaultValue={event.rules ?? ""} help="Paragrafları boş satırla ayır" />
            <DateTimeField name="applicationOpensAt" label="Başvuru açılış" initial={iso(event.applicationOpensAt)} />
            <DateTimeField name="applicationClosesAt" label="Başvuru kapanış" initial={iso(event.applicationClosesAt)} />
            <DateTimeField name="jamStartsAt" label="Jam başlangıcı" initial={iso(event.jamStartsAt)} help="Geri sayım hedefi" />
            <DateTimeField name="jamEndsAt" label="Jam bitişi" initial={iso(event.jamEndsAt)} help="Uzatmalar Jam sekmesinden" />
            <DateTimeField name="themeRevealAt" label="Jam teması açıklanma" initial={iso(event.themeRevealAt)} />
            {!readOnly && <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>}
          </ActionForm>
        </HudCard></section>

        <section id="durum"><HudCard title="Durum" badge={<StatusBadge status={event.status} />}>
          <p>{applicationCount} başvuru var. <a href={`/?onizleme=${event.id}`} target="_blank" rel="noopener">Vitrini ön izle ↗</a></p>
          {event.status === "draft" && (blockers.length
            ? <p className="field__error">Yayına almak için eksikler: {blockers.join(", ")}.</p>
            : <ActionForm action={setEventStatusAction} hidden={{ ...hid, to: "published" }}><SubmitButton pendingText="…">Yayına al</SubmitButton></ActionForm>)}
          {event.status === "published" && (
            <div className="editor__row">
              <ActionForm action={setEventStatusAction} hidden={{ ...hid, to: "archived" }}><SubmitButton variant="danger" pendingText="…">Arşivle (geri alınamaz)</SubmitButton></ActionForm>
              {applicationCount === 0 && <ActionForm action={setEventStatusAction} hidden={{ ...hid, to: "draft" }}><SubmitButton variant="secondary" pendingText="…">Taslağa al</SubmitButton></ActionForm>}
            </div>
          )}
        </HudCard></section>

        <section id="asamalar"><HudCard title="Aşamalar (bölüm haritası)">
          <ActionForm action={replaceStagesAction} hidden={hid} disabled={readOnly}>
            <ListEditor addLabel="Aşama ekle" disabled={readOnly} max={20} columns={[
              { key: "code", label: "Kod", type: "text", width: "80px", placeholder: "1-1" },
              { key: "title", label: "Başlık", type: "text", width: "200px" },
              { key: "startsAt", label: "Başlangıç", type: "datetime", width: "200px" },
              { key: "endsAt", label: "Bitiş", type: "datetime", width: "200px" },
            ]} initial={stages.map((x) => ({ code: x.code, title: x.title, startsAt: x.startsAt.toISOString(), endsAt: x.endsAt.toISOString() }))} />
            {!readOnly && <SubmitButton pendingText="Kaydediliyor…">Aşamaları kaydet</SubmitButton>}
          </ActionForm>
        </HudCard></section>

        <section id="sss"><HudCard title="Sık sorulan sorular">
          <ActionForm action={replaceFaqsAction} hidden={hid} disabled={readOnly}>
            <ListEditor addLabel="Soru ekle" disabled={readOnly} columns={[
              { key: "question", label: "Soru", type: "text", width: "100%" },
              { key: "answer", label: "Yanıt", type: "textarea", width: "100%" },
            ]} initial={faqs.map((f) => ({ question: f.question, answer: f.answer }))} />
            {!readOnly && <SubmitButton pendingText="Kaydediliyor…">SSS kaydet</SubmitButton>}
          </ActionForm>
        </HudCard></section>

        <section id="tema"><HudCard title={`Tema · güncel v${current?.version ?? "–"}`}>
          <ActionForm action={publishThemeAction} hidden={hid} disabled={readOnly}>
            <ThemeEditor current={current?.tokens ?? {}} eventName={event.name} disabled={readOnly} />
          </ActionForm>
          <h3 className="hud-card__title editor__subtitle">Sürüm geçmişi</h3>
          <ol className="versions">
            {themes.map((t) => (
              <li key={t.id}>
                <span className="font-mono">v{t.version}</span>
                <span>{shortDate(t.createdAt)}</span>
                <span className="versions__swatches" aria-hidden="true">{Object.entries(t.tokens).filter(([k]) => k.startsWith("color-")).map(([k, v]) => <i key={k} style={{ background: v }} />)}</span>
                {t.id === event.currentThemeId ? <span className="badge badge--neon">GÜNCEL</span>
                  : !readOnly && <ActionForm action={republishThemeAction} hidden={{ ...hid, themeId: t.id }} className="inline-form"><SubmitButton variant="secondary" pendingText="…">Yeniden yayımla</SubmitButton></ActionForm>}
              </li>
            ))}
          </ol>
        </HudCard></section>
      </div>
    </div>
  );
}
