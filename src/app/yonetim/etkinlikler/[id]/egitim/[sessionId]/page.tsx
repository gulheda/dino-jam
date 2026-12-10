import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelSessionAction, updateSessionAction } from "@/app/actions/training";
import { SessionPlanFields } from "@/components/training/SessionPlanFields";
import { ActionForm, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { eventInstructors, getSessionForEdit } from "@/server/services/training";

export const metadata: Metadata = { title: "Oturumu düzenle" };
export const dynamic = "force-dynamic";

export default async function SessionEditPage({ params }: { params: Promise<{ id: string; sessionId: string }> }) {
  const { id, sessionId } = await params;
  const s = await requireUser(`/yonetim/etkinlikler/${id}/egitim/${sessionId}`);
  const db = await getDb();
  const x = await orNotFound(getSessionForEdit(db, s.actor, sessionId));
  if (x.eventId !== id) notFound();
  const instructors = await eventInstructors(db, s.actor, id);
  return (
    <div className="teams">
      <p><Link href={`/yonetim/etkinlikler/${id}/egitim`}>← Takvim</Link></p>
      <div className="payouts__grid">
        <HudCard active title={`Düzenle · ${x.title}`}>
          <ActionForm action={updateSessionAction} hidden={{ eventId: id, sessionId }}>
            <SessionPlanFields instructors={instructors} initial={x} />
            <p className="field__help">Başlık, saat, yer ya da eğitmen değişirse katılımcılara ve eğitmenlere bildirim gider.</p>
            <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>
          </ActionForm>
        </HudCard>
        <HudCard title="İptal">
          <ActionForm action={cancelSessionAction} hidden={{ eventId: id, sessionId }}>
            <TextAreaField name="reason" label="Gerekçe" minLength={5} maxLength={300} help="Bildirimde katılımcılara gösterilir. Yoklaması ya da süre kaydı olan oturum iptal edilemez." />
            <SubmitButton variant="danger" pendingText="İptal ediliyor…">Oturumu iptal et</SubmitButton>
          </ActionForm>
        </HudCard>
      </div>
    </div>
  );
}
