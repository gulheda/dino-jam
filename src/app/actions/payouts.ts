"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { approveWork, correctMinutes, markPaid, recordWork, removeRate, setRate } from "@/server/services/payouts";
import { toFormState, str, type FormState } from "./form-state";

async function run(fd: FormData, fn: (db: Awaited<ReturnType<typeof getDb>>, actor: Awaited<ReturnType<typeof requireUser>>["actor"]) => Promise<unknown>, ok: string, values?: Record<string, string>): Promise<FormState> {
  const eventId = str(fd, "eventId");
  const s = await requireUser(`/yonetim/etkinlikler/${eventId}/hakedis`);
  try {
    await fn(await getDb(), s.actor);
  } catch (err) {
    return toFormState(err, values);
  }
  revalidatePath(`/yonetim/etkinlikler/${eventId}/hakedis`);
  return { ok };
}

export async function setRateAction(_: FormState, fd: FormData) {
  const v = { email: str(fd, "email"), sessionId: str(fd, "sessionId"), hourly: str(fd, "hourly") };
  return run(fd, (db, a) => setRate(db, a, str(fd, "eventId"), v), "Tarife kaydedildi. Onaylanmış hakedişler değişmez.", v);
}
export async function removeRateAction(_: FormState, fd: FormData) {
  return run(fd, (db, a) => removeRate(db, a, str(fd, "rateId")), "Tarife silindi.");
}
export async function recordWorkAction(_: FormState, fd: FormData) {
  const v = { email: str(fd, "email"), minutes: str(fd, "minutes"), sessionId: str(fd, "sessionId") };
  return run(fd, (db, a) => recordWork(db, a, v.sessionId, v), "Süre kaydı eklendi.", v);
}
export async function correctMinutesAction(_: FormState, fd: FormData) {
  const v = { minutes: str(fd, "minutes"), reason: str(fd, "reason") };
  return run(fd, (db, a) => correctMinutes(db, a, str(fd, "workLogId"), v), "Düzeltme kaydedildi ve denetime yazıldı.", v);
}
export async function approveWorkAction(_: FormState, fd: FormData) {
  return run(fd, (db, a) => approveWork(db, a, str(fd, "workLogId")), "Onaylandı; tutar bu tarifeyle donduruldu.");
}
export async function markPaidAction(_: FormState, fd: FormData) {
  return run(fd, (db, a) => markPaid(db, a, str(fd, "payoutId")), "Ödendi olarak işaretlendi.");
}
