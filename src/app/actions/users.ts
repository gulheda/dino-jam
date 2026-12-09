"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { assignRole, setUserActive } from "@/server/services/users";
import { toFormState, str, type FormState } from "./form-state";

export async function setUserActiveAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireUser("/yonetim/kullanicilar");
  try {
    await setUserActive(await getDb(), s.actor, str(fd, "userId"), str(fd, "active") === "1");
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/yonetim/kullanicilar");
  return { ok: str(fd, "active") === "1" ? "Kullanıcı aktifleştirildi." : "Kullanıcı pasifleştirildi, oturumları kapatıldı." };
}

export async function assignRoleAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireUser("/yonetim/kullanicilar");
  try {
    await assignRole(await getDb(), s.actor, {
      userId: str(fd, "userId"), eventId: str(fd, "eventId") || null,
      role: str(fd, "role") as Parameters<typeof assignRole>[2]["role"],
    });
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/yonetim/kullanicilar");
  return { ok: "Rol atandı." };
}
