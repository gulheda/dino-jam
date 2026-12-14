"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  clearSessionCookie, readSessionCookie, requireUser, safeNext, setSessionCookie,
} from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import {
  changePassword, consumeOneTimeToken, login, logout, requestPasswordReset, switchRole,
} from "@/server/services/auth";
import { updateProfile } from "@/server/services/profile";
import { toFormState, str, type FormState } from "./form-state";

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, "email");
  let res;
  try {
    res = await login(await getDb(), { email, password: str(fd, "password") });
  } catch (err) {
    return toFormState(err, { email });
  }
  await setSessionCookie(res.token);
  redirect(res.mustChangePassword ? "/sifre-degistir" : safeNext(fd.get("next")));
}

export async function requestResetAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, "email");
  try {
    await requestPasswordReset(await getDb(), { email });
  } catch (err) {
    return toFormState(err, { email });
  }
  return { ok: "E-posta adresin kayıtlıysa sıfırlama bağlantısını gönderdik. Bağlantı 1 saat geçerli." };
}

async function consume(purpose: "activation" | "password_reset", fd: FormData): Promise<FormState> {
  let res;
  try {
    res = await consumeOneTimeToken(await getDb(), str(fd, "t"), purpose, { password: str(fd, "password"), confirm: str(fd, "confirm") });
  } catch (err) {
    return toFormState(err);
  }
  await setSessionCookie(res.token);
  redirect("/panel");
}
export async function resetPasswordAction(_: FormState, fd: FormData) { return consume("password_reset", fd); }
export async function activateAction(_: FormState, fd: FormData) { return consume("activation", fd); }

export async function changePasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireUser("/sifre-degistir", { allowMustChange: true });
  try {
    await changePassword(await getDb(), s.actor, s.session.id, {
      current: str(fd, "current"), password: str(fd, "password"), confirm: str(fd, "confirm"),
    });
  } catch (err) {
    return toFormState(err);
  }
  redirect("/panel?m=sifre");
}

export async function logoutAction() {
  await logout(await getDb(), await readSessionCookie());
  await clearSessionCookie();
  redirect("/");
}

export async function switchRoleAction(fd: FormData) {
  const s = await requireUser("/panel");
  const [eventId = "", role = ""] = str(fd, "character").split("|");
  await switchRole(await getDb(), s.actor, s.session.id, {
    eventId: eventId || null, role: role as Parameters<typeof switchRole>[3]["role"],
  });
  revalidatePath("/panel");
}

/** Profil (ödev 01): ad, telefon, unvan, tanıtım ve vitrinde görünme tercihi. */
export async function updateProfileAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireUser("/profil");
  const values = { fullName: str(fd, "fullName"), phone: str(fd, "phone"), title: str(fd, "title"), bio: str(fd, "bio"), publicProfile: fd.get("publicProfile") === "on" ? "on" : "" };
  try {
    await updateProfile(await getDb(), s.actor, { ...values, publicProfile: values.publicProfile === "on" });
  } catch (err) {
    return toFormState(err, values);
  }
  revalidatePath("/", "layout");
  return { ok: "Profilin kaydedildi." };
}
