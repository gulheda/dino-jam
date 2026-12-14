import type { Metadata } from "next";
import Link from "next/link";
import { submitApplicationAction } from "@/app/actions/application";
import { ApplicationWizard, TranscriptInput } from "@/components/application/ApplicationWizard";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, CheckField, Field } from "@/components/ui/Form";
import { SchoolFields, SkillFields } from "@/components/application/ApplicationFields";
import { HudCard } from "@/components/ui/HudCard";
import { shortDate } from "@/lib/format";
import { getDb } from "@/server/db/client";
import { NotFoundError } from "@/server/errors";
import { getApplicationForm } from "@/server/services/application";

export const metadata: Metadata = { title: "Başvuru" };
export const dynamic = "force-dynamic";

export default async function ApplyPage() {
  let form;
  try {
    form = await getApplicationForm(await getDb());
  } catch (err) {
    if (!(err instanceof NotFoundError)) throw err;
  }
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner">
          <p className="eyebrow">SCR-05 · Lobi</p>
          <h1 className="auth__title">{form ? form.event.name : "BAŞVURU"}</h1>
          {!form || !form.open ? (
            <div className="empty">
              <Dino pose="look" size={112} label="Etrafa bakan Dino" />
              <p>Başvuru dönemi şu an kapalı.{form?.event.applicationOpensAt && form.event.applicationOpensAt > new Date()
                ? ` Başvurular ${shortDate(form.event.applicationOpensAt)} tarihinde açılıyor.` : ""}</p>
              <Link className="pixel-btn pixel-btn--primary" href="/">Ana sayfaya dön</Link>
            </div>
          ) : (
            <HudCard>
              <ActionForm action={submitApplicationAction} hidden={{ eventId: form.event.id }}>
                <ApplicationWizard steps={[
                  <div key="1" className="form">
                    <Field name="fullName" label="Ad soyad" autoComplete="name" maxLength={120} />
                    <Field name="studentNo" label="Öğrenci numarası" inputMode="numeric" pattern="\d{6,12}" maxLength={12} help="6–12 hane" />
                    <Field name="email" label="BAÜN e-posta" type="email" autoComplete="email" help="@ogr.balikesir.edu.tr ile biten adresin" />
                    <Field name="phone" label="Telefon" type="tel" autoComplete="tel" inputMode="tel" />
                  </div>,
                  <div key="2" className="form">
                    <SchoolFields faculties={form.faculties} />
                    <TranscriptInput />
                  </div>,
                  <div key="3" className="form">
                    <SkillFields fields={form.fields} />
                  </div>,
                  <div key="4" className="form">
                    <p className="form__lead">Bilgilerini kontrol et. Gönderdikten sonra durumunu Lobi bağlantısından takip edebilirsin.</p>
                    <CheckField name="kvkkConsent" label="Aydınlatma metnini okudum; başvurumun değerlendirilmesi için kişisel verilerimin işlenmesine açık rıza veriyorum.">
                      <details className="kvkk">
                        <summary>Aydınlatma metni (özet)</summary>
                        <p>Ad, öğrenci numarası, iletişim bilgileri, not ortalaman ve transkriptin yalnızca {form.event.name} başvurusunun değerlendirilmesi için Balıkesir Üniversitesi oyun geliştirme kampı organizasyon ekibi tarafından işlenir; üçüncü kişilerle paylaşılmaz ve etkinlik arşivinde yayımlanmaz. Öğrenci numaran, telefonun, not ortalaman ve transkriptin yalnızca yetkili organizatörlere görünür. Başvurunu e-postana gelen takip bağlantısını açarak doğrularsın; öğrenciliğini organizatörler transkriptinden onaylar.</p>
                      </details>
                    </CheckField>
                  </div>,
                ]} />
              </ActionForm>
            </HudCard>
          )}
        </div>
      </main>
    </>
  );
}
