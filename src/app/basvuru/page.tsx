import type { Metadata } from "next";
import Link from "next/link";
import { submitApplicationAction } from "@/app/actions/application";
import { ApplicationWizard, TranscriptInput } from "@/components/application/ApplicationWizard";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, CheckField, Field, SelectField, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { shortDate } from "@/lib/format";
import { getDb } from "@/server/db/client";
import { NotFoundError } from "@/server/errors";
import { getApplicationForm } from "@/server/services/application";
import type { FormFieldDef } from "@/server/services/application.schema";

export const metadata: Metadata = { title: "Başvuru" };
export const dynamic = "force-dynamic";

const FACULTIES = [
  "Mühendislik Fakültesi", "Fen-Edebiyat Fakültesi", "Necatibey Eğitim Fakültesi", "İktisadi ve İdari Bilimler Fakültesi",
  "Mimarlık Fakültesi", "Güzel Sanatlar Fakültesi", "Tıp Fakültesi", "Sağlık Bilimleri Fakültesi", "Turizm Fakültesi",
];

function Dynamic({ f }: { f: FormFieldDef }) {
  const name = `extra_${f.key}`;
  const common = { name, label: f.label, required: f.required, help: f.help ?? undefined };
  if (f.type === "select") return <SelectField {...common} options={f.options} />;
  if (f.type === "textarea") return <TextAreaField {...common} maxLength={1000} />;
  if (f.type === "checkbox") return <CheckField {...common} />;
  return <Field {...common} type={f.type === "url" ? "url" : "text"} maxLength={300} />;
}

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
                    <Field name="faculty" label="Fakülte" list="fakulteler" maxLength={120} />
                    <datalist id="fakulteler">{FACULTIES.map((f) => <option key={f} value={f} />)}</datalist>
                    <Field name="department" label="Bölüm" maxLength={120} />
                    <SelectField name="classYear" label="Sınıf" options={[1, 2, 3, 4, 5, 6].map((n) => [String(n), `${n}. sınıf`])} />
                    <TranscriptInput />
                  </div>,
                  <div key="3" className="form">
                    <Field name="githubUrl" label="GitHub profili" type="url" required={false} help="https://github.com/kullanici-adi" />
                    <TextAreaField name="motivation" label="Neden DINO JAM?" minLength={20} maxLength={2000} help="20–2000 karakter. Ne yapmak istediğini, neyi öğrenmek istediğini anlat." />
                    {form.fields.map((f) => <Dynamic key={f.key} f={f} />)}
                  </div>,
                  <div key="4" className="form">
                    <p className="form__lead">Bilgilerini kontrol et. Gönderdikten sonra durumunu Lobi bağlantısından takip edebilirsin.</p>
                    <CheckField name="kvkkConsent" label="Aydınlatma metnini okudum; başvurumun değerlendirilmesi için kişisel verilerimin işlenmesine açık rıza veriyorum.">
                      <details className="kvkk">
                        <summary>Aydınlatma metni (özet)</summary>
                        <p>Ad, öğrenci numarası, iletişim bilgileri ve transkriptin yalnızca {form.event.name} başvurusunun değerlendirilmesi için Balıkesir Üniversitesi oyun geliştirme kampı organizasyon ekibi tarafından işlenir; üçüncü kişilerle paylaşılmaz ve etkinlik arşivinde yayımlanmaz. Öğrenci numaran, telefonun ve transkriptin yalnızca yetkili organizatörlere görünür.</p>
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
