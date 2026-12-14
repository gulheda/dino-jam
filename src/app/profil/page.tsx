import type { Metadata } from "next";
import Link from "next/link";
import { updateProfileAction } from "@/app/actions/auth";
import { TopBar } from "@/components/TopBar";
import { ActionForm, CheckField, Field, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { getProfile } from "@/server/services/profile";

export const metadata: Metadata = { title: "Profilim" };
export const dynamic = "force-dynamic";

/** SCR-04 ek: profil düzenleme (ödev 01). Yalnızca oturum sahibinin kendi kaydı. */
export default async function ProfilePage() {
  const s = await requireUser("/profil");
  const p = await getProfile(await getDb(), s.actor);
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner">
          <p className="eyebrow"><Link href="/panel">Panel</Link> · Profil</p>
          <h1 className="auth__title">PROFİLİM</h1>
          <HudCard title={p.email}>
            <ActionForm action={updateProfileAction}>
              <Field name="fullName" label="Ad soyad" autoComplete="name" maxLength={120} defaultValue={p.fullName} />
              <Field name="phone" label="Telefon" type="tel" inputMode="tel" autoComplete="tel" required={false} maxLength={20} defaultValue={p.phone ?? ""} help="Yalnızca sen ve organizasyon ekibi görür" />
              {p.isStaff && (
                <>
                  <Field name="title" label="Unvan" required={false} maxLength={80} defaultValue={p.title ?? ""} help="Ör. Dr. Öğr. Üyesi, Oyun geliştirici" />
                  <TextAreaField name="bio" label="Kısa tanıtım" required={false} maxLength={400} defaultValue={p.bio ?? ""} help="En çok 400 karakter" />
                  <div className="profile__public">
                    <CheckField name="publicProfile" required={false} defaultValue={p.publicProfile ? "on" : ""}
                      label="Adım, unvanım ve tanıtımım etkinlik sayfasında ve arşivde ekip listesinde görünsün" />
                  </div>
                </>
              )}
              <p className="field__help">E-posta adresin hesabının kimliğidir; değiştirmek için sistem yöneticisine yaz. Şifre için <Link href="/sifre-degistir">Şifremi değiştir</Link>.</p>
              <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>
            </ActionForm>
          </HudCard>
        </div>
      </main>
    </>
  );
}
