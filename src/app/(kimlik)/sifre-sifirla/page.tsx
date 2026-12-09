import type { Metadata } from "next";
import { resetPasswordAction } from "@/app/actions/auth";
import { AuthShell, InvalidLink } from "@/components/auth/AuthShell";
import { ActionForm, Field, SubmitButton } from "@/components/ui/Form";
import { getDb } from "@/server/db/client";
import { isOneTimeTokenUsable } from "@/server/services/auth";

export const metadata: Metadata = { title: "Şifre sıfırla", referrer: "no-referrer" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  const usable = await isOneTimeTokenUsable(await getDb(), t, "password_reset");
  return (
    <AuthShell eyebrow="SCR-04 · Kurtarma" title="YENİ ŞİFRE" pose={usable ? "idle" : "look"}>
      {usable && t ? (
        <ActionForm action={resetPasswordAction} hidden={{ t }}>
          <Field name="password" label="Yeni şifre" type="password" autoComplete="new-password" help="En az 10 karakter, en az bir harf ve bir rakam." />
          <Field name="confirm" label="Yeni şifre (tekrar)" type="password" autoComplete="new-password" />
          <SubmitButton pendingText="Kaydediliyor…">Şifreyi kaydet</SubmitButton>
        </ActionForm>
      ) : <InvalidLink retryHref={"/sifremi-unuttum"} />}
    </AuthShell>
  );
}
