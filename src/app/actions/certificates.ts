"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { issueCertificate, issueEligible, revokeCertificate } from "@/server/services/certificates";
import { toFormState, str, type FormState } from "./form-state";

const admin = (fd: FormData) => `/yonetim/etkinlikler/${str(fd, "eventId")}/sertifikalar`;

export async function issueEligibleAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireUser(admin(fd));
  let n: number;
  try {
    n = (await issueEligible(await getDb(), s.actor, str(fd, "eventId"))).issued;
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath(admin(fd)); revalidatePath("/sertifikalarim");
  return { ok: n ? `${n} belge tanımlandı; sahipleri Sertifikalarım sayfasında görür.` : "Koşulu sağlayıp belgesi olmayan kimse yok." };
}

export async function issueCertificateAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireUser(admin(fd));
  const values = { userId: str(fd, "userId"), kind: str(fd, "kind") };
  let code: string;
  try {
    code = (await issueCertificate(await getDb(), s.actor, str(fd, "eventId"), values)).code;
  } catch (err) {
    return toFormState(err, values);
  }
  revalidatePath(admin(fd)); revalidatePath("/sertifikalarim");
  return { ok: `Belge tanımlandı: ${code}` };
}

export async function revokeCertificateAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireUser(admin(fd));
  const values = { reason: str(fd, "reason") };
  try {
    await revokeCertificate(await getDb(), s.actor, str(fd, "id"), values);
  } catch (err) {
    return toFormState(err, values);
  }
  revalidatePath(admin(fd)); revalidatePath("/sertifikalarim");
  // İptal formu satırla birlikte kaybolur; mesaj sayfa üstünde gösterilir.
  redirect(`${admin(fd)}?kayit=${encodeURIComponent("Belge iptal edildi; doğrulamada artık geçersiz görünür.")}`);
}
