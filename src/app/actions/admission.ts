"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { kickJobs } from "@/server/jobs-runner";
import { applyShortlist, decide, respondToInvitation, retryEmail, type Decision } from "@/server/services/admission";
import { setStudentVerified } from "@/server/services/application";
import { toFormState, str, type FormState } from "./form-state";

const DONE: Record<Decision, string> = { accept: "Aday kabul edildi; davetiye e-postası kuyruğa alındı.", waitlist: "Aday yedek listesine alındı.", reject: "Aday reddedildi; bilgilendirme e-postası kuyruğa alındı." };

function refresh(eventId: string) {
  revalidatePath(`/yonetim/etkinlikler/${eventId}`, "layout");
  after(kickJobs);
}

export async function decideAction(_: FormState, fd: FormData): Promise<FormState> {
  const appId = str(fd, "applicationId");
  const eventId = str(fd, "eventId");
  const decision = str(fd, "decision") as Decision;
  const values = { reason: str(fd, "reason") };
  const s = await requireUser(`/yonetim/etkinlikler/${eventId}/adaylar/${appId}`);
  if (!(decision in DONE)) return { error: "Geçersiz karar." };
  if (decision === "reject" && fd.get("confirm") !== "on") return { error: "Reddetmek için onay kutusunu işaretle.", fields: { confirm: ["Ret kararını onayla."] }, values };
  try {
    await decide(await getDb(), s.actor, appId, decision, new Date(), values.reason);
  } catch (err) {
    return toFormState(err, values);
  }
  refresh(eventId);
  return { ok: DONE[decision] };
}

export async function applyShortlistAction(_: FormState, fd: FormData): Promise<FormState> {
  const eventId = str(fd, "eventId");
  const s = await requireUser(`/yonetim/etkinlikler/${eventId}/kabul`);
  try {
    const r = await applyShortlist(await getDb(), s.actor, eventId);
    if (r.accepted + r.waitlisted === 0) return { ok: "Uygulanacak yeni aday yok: kontenjan ve yedek listesi dolu ya da puanlanmış aday kalmadı." };
    refresh(eventId);
    return { ok: `${r.accepted} aday kabul edildi, ${r.waitlisted} aday yedeğe alındı.` };
  } catch (err) {
    return toFormState(err);
  }
}

export async function retryEmailAction(_: FormState, fd: FormData): Promise<FormState> {
  const eventId = str(fd, "eventId");
  const s = await requireUser(`/yonetim/etkinlikler/${eventId}/kabul`);
  try {
    await retryEmail(await getDb(), s.actor, str(fd, "outboxId"));
  } catch (err) {
    return toFormState(err);
  }
  refresh(eventId);
  return { ok: "E-posta yeniden sıraya alındı." };
}

/** Lobi: takip bağlantısıyla katılım yanıtı (oturum gerekmez; belirteç yetkidir). */
export async function respondAction(_: FormState, fd: FormData): Promise<FormState> {
  const k = str(fd, "k");
  const answer = str(fd, "answer") === "yes" ? "yes" : "no";
  try {
    await respondToInvitation(await getDb(), k, answer);
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/lobi/basvuru");
  after(kickJobs);
  return { ok: answer === "yes" ? "Katılımın onaylandı. Görüşmek üzere!" : "Yanıtın kaydedildi. Yerini sıradaki arkadaşına verdik; teşekkürler!" };
}

/** Öğrencilik onayı (ödev 03): organizatör transkripti inceledikten sonra. */
export async function verifyStudentAction(_: FormState, fd: FormData): Promise<FormState> {
  const appId = str(fd, "applicationId");
  const eventId = str(fd, "eventId");
  const verified = str(fd, "verified") === "1";
  const s = await requireUser(`/yonetim/etkinlikler/${eventId}/adaylar/${appId}`);
  if (verified && fd.get("confirm") !== "on") return { error: "Transkripti incelediğini onayla.", fields: { confirm: ["Onay kutusunu işaretle."] } };
  try {
    await setStudentVerified(await getDb(), s.actor, appId, { verified });
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath(`/yonetim/etkinlikler/${eventId}`, "layout");
  return { ok: verified ? "Öğrencilik onaylandı." : "Öğrencilik onayı kaldırıldı." };
}
