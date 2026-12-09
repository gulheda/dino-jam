import type { Metadata } from "next";
import Link from "next/link";
import { changePasswordAction } from "@/app/actions/auth";
import { AuthShell } from "@/components/auth/AuthShell";
import { ActionForm, Alert, Field, SubmitButton } from "@/components/ui/Form";
import { requireUser } from "@/server/auth/current";

export const metadata: Metadata = { title: "Şifre değiştir" };

export default async function ChangePasswordPage() {
  const s = await requireUser("/sifre-degistir", { allowMustChange: true });
  return (
    <AuthShell eyebrow="SCR-04 · Güvenlik" title="ŞİFRENİ YENİLE"
      footer={s.user.mustChangePassword ? undefined : <Link href="/panel">Panele dön</Link>}>
      <ActionForm action={changePasswordAction}>
        {s.user.mustChangePassword && <Alert tone="info">Devam etmeden önce geçici şifreni değiştirmen gerekiyor.</Alert>}
        <Field name="current" label="Mevcut şifre" type="password" autoComplete="current-password" />
        <Field name="password" label="Yeni şifre" type="password" autoComplete="new-password" help="En az 10 karakter, en az bir harf ve bir rakam." />
        <Field name="confirm" label="Yeni şifre (tekrar)" type="password" autoComplete="new-password" />
        <SubmitButton pendingText="Kaydediliyor…">Şifreyi değiştir</SubmitButton>
      </ActionForm>
    </AuthShell>
  );
}
