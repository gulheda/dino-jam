"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { drawInputs, hideInput, saveMyInputs, setInputsDeadline } from "@/server/services/creative";
import { toFormState, str, type FormState } from "./form-state";

const admin = (fd: FormData) => `/yonetim/etkinlikler/${str(fd, "eventId")}/girdiler`;
const SLOT = /^(concept|color|sentence)_\d$/;

export async function saveInputsAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireUser("/girdiler");
  const raw: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (SLOT.test(k)) raw[k] = String(v);
  try {
    const r = await saveMyInputs(await getDb(), s.actor, str(fd, "eventId"), raw);
    revalidatePath("/girdiler"); revalidatePath("/panel");
    return { ok: r.filled >= r.required ? "Girdilerin sandıkta. Son tarihe kadar değiştirebilirsin." : `Kaydedildi: ${r.filled}/${r.required} girdi. Kalanları son tarihe kadar ekleyebilirsin.` };
  } catch (err) {
    return toFormState(err, raw);
  }
}

async function adminRun(fd: FormData, fn: (db: Awaited<ReturnType<typeof getDb>>, a: Awaited<ReturnType<typeof requireUser>>["actor"]) => Promise<string>, values?: Record<string, string>): Promise<FormState> {
  const s = await requireUser(admin(fd));
  try {
    const ok = await fn(await getDb(), s.actor);
    revalidatePath(admin(fd)); revalidatePath("/takim");
    return { ok };
  } catch (err) {
    return toFormState(err, values);
  }
}

export async function setInputsDeadlineAction(_: FormState, fd: FormData) {
  return adminRun(fd, async (db, a) => { await setInputsDeadline(db, a, str(fd, "eventId"), { closesAt: str(fd, "closesAt") }); return "Son tarih kaydedildi."; }, { closesAt: str(fd, "closesAt") });
}

export async function hideInputAction(_: FormState, fd: FormData) {
  return adminRun(fd, async (db, a) => { await hideInput(db, a, str(fd, "inputId"), { reason: str(fd, "reason") }); return "Girdi gizlendi; dağıtılmışsa sandıktan çıkarıldı."; }, { reason: str(fd, "reason") });
}

export async function drawInputsAction(_: FormState, fd: FormData) {
  return adminRun(fd, async (db, a) => {
    const r = await drawInputs(db, a, str(fd, "eventId"));
    return `${r.teams} takımın sandığı dolduruldu (${r.inputs} girdi).${r.short ? ` ${r.short} takımın sandığı eksik kaldı: havuzda uygun girdi yok.` : ""}`;
  });
}
