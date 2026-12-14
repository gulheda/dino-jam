import type { Metadata } from "next";
import Link from "next/link";
import { updateApplicationAction } from "@/app/actions/application";
import { SchoolFields, SkillFields } from "@/components/application/ApplicationFields";
import { TranscriptInput } from "@/components/application/ApplicationWizard";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, Field, SubmitButton } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { getDb } from "@/server/db/client";
import { getApplicationForEdit } from "@/server/services/application";

export const metadata: Metadata = { title: "Başvuruyu güncelle", referrer: "no-referrer", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** SCR-06 ek: başvuru penceresi açıkken ve karar verilmeden başvuru sahibi bilgilerini günceller (ödev 03). */
export default async function EditApplicationPage({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const { k } = await searchParams;
  const data = await getApplicationForEdit(await getDb(), k);
  const back = `/lobi/basvuru?k=${encodeURIComponent(k ?? "")}`;
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner">
          <p className="eyebrow">SCR-06 · Lobi</p>
          <h1 className="auth__title">BAŞVURUYU GÜNCELLE</h1>
          {!data ? (
            <div className="empty">
              <Dino pose="look" size={112} label="Etrafa bakan Dino" />
              <p>Bu takip bağlantısı geçersiz. Başvuru e-postandaki bağlantıyı eksiksiz açtığından emin ol.</p>
              <Link className="pixel-btn pixel-btn--secondary" href="/">Ana sayfa</Link>
            </div>
          ) : !data.canEdit ? (
            <div className="empty">
              <Dino pose="scratch" size={112} label="Başını kaşıyan Dino" />
              <p>Başvurun artık güncellenemez: başvuru dönemi kapandı ya da başvurun için karar verildi.</p>
              <Link className="pixel-btn pixel-btn--secondary" href={back}>Başvuru durumuna dön</Link>
            </div>
          ) : (
            <HudCard title={`${data.eventName} · #${data.app.id.slice(0, 8).toUpperCase()}`}>
              <p className="field__help">Öğrenci numaran ({data.app.studentNo}) ve e-posta adresin değiştirilemez. Not ortalamanı ya da transkriptini değiştirirsen organizatörler öğrenciliğini yeniden onaylar.</p>
              <ActionForm action={updateApplicationAction} hidden={{ k: k ?? "" }}>
                <h2 className="wizard__title">KİMLİK</h2>
                <Field name="fullName" label="Ad soyad" autoComplete="name" maxLength={120} defaultValue={data.app.fullName} />
                <Field name="phone" label="Telefon" type="tel" autoComplete="tel" inputMode="tel" defaultValue={data.app.phone} />
                <h2 className="wizard__title">OKUL</h2>
                <SchoolFields faculties={data.faculties} v={data.app} />
                <TranscriptInput required={false} help="Boş bırakırsan mevcut transkriptin kalır. Yeni PDF seçersen onun yerine geçer." />
                <h2 className="wizard__title">YETENEKLER</h2>
                <SkillFields fields={data.fields} v={data.app} />
                <div className="editor__row">
                  <SubmitButton pendingText="Kaydediliyor…">Güncellemeyi kaydet</SubmitButton>
                  <Link className="pixel-btn pixel-btn--secondary" href={back}>Vazgeç</Link>
                </div>
              </ActionForm>
            </HudCard>
          )}
        </div>
      </main>
    </>
  );
}
