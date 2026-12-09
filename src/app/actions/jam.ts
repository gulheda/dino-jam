"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { addDevlog, answerTicket, closeTicket, createTask, deleteTask, extendJam, openTicket, setJamTheme, setTaskStatus } from "@/server/services/jam";
import { toFormState, str, type FormState } from "./form-state";

type Fn = (db: Awaited<ReturnType<typeof getDb>>, actor: Awaited<ReturnType<typeof requireUser>>["actor"]) => Promise<unknown>;

async function run(back: string, paths: string[], fn: Fn, ok: string, values?: Record<string, string>): Promise<FormState> {
  const s = await requireUser(back);
  try {
    await fn(await getDb(), s.actor);
  } catch (err) {
    return toFormState(err, values);
  }
  for (const p of paths) revalidatePath(p);
  return { ok };
}

const admin = (fd: FormData) => `/yonetim/etkinlikler/${str(fd, "eventId")}/jam`;

export async function setJamThemeAction(_: FormState, fd: FormData) {
  return run(admin(fd), [admin(fd)], (db, a) => setJamTheme(db, a, str(fd, "eventId"), str(fd, "theme")), "Tema kaydedildi. Açıklanana kadar kimse, sen de dahil, göremez.");
}
export async function extendJamAction(_: FormState, fd: FormData) {
  const v = { minutes: str(fd, "minutes"), reason: str(fd, "reason") };
  return run(admin(fd), [admin(fd), "/jam"], (db, a) => extendJam(db, a, str(fd, "eventId"), v), "Süre uzatıldı; arenadaki geri sayım güncellendi.", v);
}

const board = ["/takim"];
export async function createTaskAction(_: FormState, fd: FormData) {
  const v = { title: str(fd, "title"), assigneeId: str(fd, "assigneeId") };
  return run("/takim", board, (db, a) => createTask(db, a, str(fd, "teamId"), v), "Görev eklendi.", v);
}
export async function setTaskStatusAction(_: FormState, fd: FormData) {
  return run("/takim", board, (db, a) => setTaskStatus(db, a, str(fd, "taskId"), str(fd, "status")), "Görev taşındı.");
}
export async function deleteTaskAction(_: FormState, fd: FormData) {
  return run("/takim", board, (db, a) => deleteTask(db, a, str(fd, "taskId")), "Görev silindi.");
}
export async function addDevlogAction(_: FormState, fd: FormData) {
  const v = { body: str(fd, "body") };
  return run("/takim", board, (db, a) => addDevlog(db, a, str(fd, "teamId"), v.body), "Devlog paylaşıldı.", v);
}
export async function openTicketAction(_: FormState, fd: FormData) {
  const v = { subject: str(fd, "subject"), body: str(fd, "body") };
  return run("/takim", [...board, "/destek"], (db, a) => openTicket(db, a, str(fd, "teamId"), v), "Talebin iletildi; eğitmenler yanıtlayınca burada görünür.", v);
}
export async function answerTicketAction(_: FormState, fd: FormData) {
  const v = { reply: str(fd, "reply") };
  return run("/destek", ["/destek", "/takim"], (db, a) => answerTicket(db, a, str(fd, "ticketId"), v.reply), "Yanıt gönderildi.", v);
}
export async function closeTicketAction(_: FormState, fd: FormData) {
  return run("/takim", ["/destek", "/takim"], (db, a) => closeTicket(db, a, str(fd, "ticketId")), "Talep kapatıldı.");
}
