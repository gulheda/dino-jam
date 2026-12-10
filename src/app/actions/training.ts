"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { addMaterial, answerQuestion, askQuestion, cancelSession, deleteMaterial, planSession, rateSession, updateSession } from "@/server/services/training";
import { getStore } from "@/server/storage";
import { MATERIAL_MAX_BYTES } from "@/lib/material";
import { toFormState, str, type FormState } from "./form-state";

type Fn = (db: Awaited<ReturnType<typeof getDb>>, actor: Awaited<ReturnType<typeof requireUser>>["actor"]) => Promise<unknown>;

async function run(back: string, paths: string[], fn: Fn, ok: string | ((r: unknown) => string), values?: Record<string, string>): Promise<FormState> {
  const s = await requireUser(back);
  let r: unknown;
  try {
    r = await fn(await getDb(), s.actor);
  } catch (err) {
    return toFormState(err, values);
  }
  for (const p of paths) revalidatePath(p);
  return { ok: typeof ok === "string" ? ok : ok(r) };
}

const planValues = (fd: FormData) => ({
  title: str(fd, "title"), description: str(fd, "description"), startsAt: str(fd, "startsAt"), endsAt: str(fd, "endsAt"), location: str(fd, "location"),
});
const admin = (fd: FormData) => `/yonetim/etkinlikler/${str(fd, "eventId")}/egitim`;

export async function planSessionAction(_: FormState, fd: FormData) {
  const v = planValues(fd);
  const instructorIds = fd.getAll("instructorIds").map(String);
  return run(admin(fd), [admin(fd), "/egitim"], (db, a) => planSession(db, a, str(fd, "eventId"), { ...v, instructorIds }), "Oturum takvime eklendi.", { ...v, instructorIds: instructorIds.join(",") });
}

export async function updateSessionAction(_: FormState, fd: FormData) {
  const v = planValues(fd);
  const instructorIds = fd.getAll("instructorIds").map(String);
  const id = str(fd, "sessionId");
  return run(`${admin(fd)}/${id}`, [admin(fd), `${admin(fd)}/${id}`, "/egitim", `/egitim/${id}`], (db, a) => updateSession(db, a, id, { ...v, instructorIds }),
    (r) => {
      const { notified, fields } = r as { notified: number; fields: string[] };
      if (fields.length === 0) return "Değişiklik yok.";
      return notified ? `Kaydedildi. ${notified} kişiye değişiklik bildirimi kuyruğa alındı.` : "Kaydedildi (bildirim gerektiren değişiklik yok).";
    }, { ...v, instructorIds: instructorIds.join(",") });
}

export async function cancelSessionAction(_: FormState, fd: FormData) {
  const back = admin(fd);
  const r = await run(back, [back, "/egitim"], (db, a) => cancelSession(db, a, str(fd, "sessionId"), str(fd, "reason")), "İptal edildi.", { reason: str(fd, "reason") });
  if (r.ok) redirect(`${back}?iptal=1`);
  return r;
}

export async function addMaterialAction(_: FormState, fd: FormData) {
  const id = str(fd, "sessionId");
  const v = { title: str(fd, "title"), url: str(fd, "url") };
  const file = fd.get("file");
  let upload: { name: string; bytes: Uint8Array } | undefined;
  if (file instanceof File && file.size > 0) {
    if (file.size > MATERIAL_MAX_BYTES) return { error: "Dosya kabul edilmedi.", fields: { file: ["Materyal en fazla 25 MB olabilir."] }, values: v };
    upload = { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
  }
  return run(`/egitim/${id}`, [`/egitim/${id}`, "/egitim"], (db, a) => addMaterial(db, a, id, v, upload, getStore()), "Materyal envantere eklendi.", v);
}

export async function deleteMaterialAction(_: FormState, fd: FormData) {
  const id = str(fd, "sessionId");
  return run(`/egitim/${id}`, [`/egitim/${id}`, "/egitim"], (db, a) => deleteMaterial(db, a, str(fd, "materialId"), getStore()), "Materyal silindi.");
}

export async function askQuestionAction(_: FormState, fd: FormData) {
  const id = str(fd, "sessionId");
  const v = { body: str(fd, "body") };
  return run(`/egitim/${id}`, [`/egitim/${id}`], (db, a) => askQuestion(db, a, id, v), "Sorun eğitmene iletildi.", v);
}

export async function answerQuestionAction(_: FormState, fd: FormData) {
  const id = str(fd, "sessionId");
  const v = { answer: str(fd, "answer") };
  return run(`/egitim/${id}`, [`/egitim/${id}`], (db, a) => answerQuestion(db, a, str(fd, "questionId"), v), "Yanıt kaydedildi.", v);
}

export async function rateSessionAction(_: FormState, fd: FormData) {
  const id = str(fd, "sessionId");
  const v = { rating: str(fd, "rating"), comment: str(fd, "comment") };
  return run(`/egitim/${id}`, [`/egitim/${id}`, "/egitim"], (db, a) => rateSession(db, a, id, v), "Değerlendirmen kaydedildi. Teşekkürler!", v);
}
