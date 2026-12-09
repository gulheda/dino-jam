import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loginAction } from "@/app/actions/auth";
import { AuthShell } from "@/components/auth/AuthShell";
import { ActionForm, Field, SubmitButton } from "@/components/ui/Form";
import { currentSession, safeNext } from "@/server/auth/current";

export const metadata: Metadata = { title: "Giriş" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await currentSession()) redirect(next);
  return (
    <AuthShell eyebrow="SCR-04 · Lobi kapısı" title="GİRİŞ"
      footer={<><Link href="/sifremi-unuttum">Şifremi unuttum</Link> · <Link href="/basvuru">Hesabın yok mu? Başvur</Link></>}>
      <ActionForm action={loginAction} hidden={{ next }}>
        <Field name="email" label="E-posta" type="email" autoComplete="email" />
        <Field name="password" label="Şifre" type="password" autoComplete="current-password" />
        <SubmitButton>Giriş yap</SubmitButton>
      </ActionForm>
    </AuthShell>
  );
}
