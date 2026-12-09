"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { kickJobs } from "@/server/jobs-runner";
import { requeueGithub, saveReview } from "@/server/services/review";
import { can } from "@/server/auth/can";
import { toFormState, str, type FormState } from "./form-state";

export async function saveReviewAction(_: FormState, fd: FormData): Promise<FormState> {
  const appId = str(fd, "applicationId");
  const eventId = str(fd, "eventId");
  const s = await requireUser(`/yonetim/etkinlikler/${eventId}/adaylar/${appId}`);
  const scores: Record<string, string> = {};
  const values: Record<string, string> = { note: str(fd, "note") };
  for (const [k, v] of fd.entries()) if (k.startsWith("score:") && typeof v === "string") { scores[k.slice(6)] = v; values[k] = v; }
  try {
    await saveReview(await getDb(), s.actor, appId, { scores: Object.fromEntries(Object.entries(scores).map(([k, v]) => [k, v === "" ? undefined : Number(v)])), note: values.note });
  } catch (err) {
    const st = toFormState(err, values);
    // Kriter adlı alan hatalarını form alan adlarına eşle.
    if (st.fields) st.fields = Object.fromEntries(Object.entries(st.fields).map(([k, v]) => [k === "note" ? k : `score:${k}`, v]));
    return st;
  }
  revalidatePath(`/yonetim/etkinlikler/${eventId}/adaylar`, "layout");
  return { ok: "Puanın kaydedildi." };
}

export async function refreshGithubAction(_: FormState, fd: FormData): Promise<FormState> {
  const eventId = str(fd, "eventId");
  const s = await requireUser(`/yonetim/etkinlikler/${eventId}/adaylar`);
  if (!can(s.actor, "application.read", { eventId })) return { error: "Bu işlem için yetkin yok." };
  const queued = await requeueGithub(await getDb(), s.actor, eventId);
  if (queued === 0) return { ok: "Yenilenecek GitHub profili yok; tüm bağlantılı adayların verisi güncel." };
  const r = await kickJobs();
  revalidatePath(`/yonetim/etkinlikler/${eventId}/adaylar`);
  return r ? { ok: `GitHub: ${r.done} güncellendi, ${r.retried} daha sonra yeniden denenecek, ${r.failed} başarısız.` } : { error: "GitHub verileri şu an alınamadı; başvuru ve değerlendirme etkilenmez." };
}
