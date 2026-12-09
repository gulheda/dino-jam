import type { Metadata } from "next";
import Link from "next/link";
import { requestResetAction } from "@/app/actions/auth";
import { AuthShell } from "@/components/auth/AuthShell";
import { ActionForm, Field, SubmitButton } from "@/components/ui/Form";

export const metadata: Metadata = { title: "Şifremi unuttum" };

export default function ForgotPage() {
  return (
    <AuthShell eyebrow="SCR-04 · Kurtarma" title="ŞİFREMİ UNUTTUM" pose="look" footer={<Link href="/giris">Girişe dön</Link>}>
      <ActionForm action={requestResetAction} replaceOnSuccess>
        <p className="form__lead">Kayıtlı e-posta adresini yaz, sana tek kullanımlık bir sıfırlama bağlantısı gönderelim.</p>
        <Field name="email" label="E-posta" type="email" autoComplete="email" />
        <SubmitButton pendingText="Gönderiliyor…">Bağlantı gönder</SubmitButton>
      </ActionForm>
    </AuthShell>
  );
}
