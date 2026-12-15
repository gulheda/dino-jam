"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import {
  addWorkspace, assignWorkspace, autoAssignWorkspaces, createStaffTask, deleteStaffTask, deleteWorkspace, setStaffTaskStatus,
} from "@/server/services/operations";
import { str, toFormState, type FormState } from "./form-state";

type Db = Awaited<ReturnType<typeof getDb>>;
type A = Awaited<ReturnType<typeof requireUser>>["actor"];

const page = (fd: FormData) => `/yonetim/etkinlikler/${str(fd, "eventId")}/operasyon`;

async function run(fd: FormData, fn: (db: Db, a: A) => Promise<unknown>, ok: string | ((r: unknown) => string), values?: Record<string, string>, extra: string[] = []): Promise<FormState> {
  const back = str(fd, "eventId") ? page(fd) : "/panel";
  const s = await requireUser(back);
  let r: unknown;
  try { r = await fn(await getDb(), s.actor); } catch (err) { return toFormState(err, values); }
  for (const p of [back, ...extra]) revalidatePath(p);
  return { ok: typeof ok === "string" ? ok : ok(r) };
}

export async function addWorkspaceAction(_: FormState, fd: FormData) {
  const v = { name: str(fd, "name"), capacity: str(fd, "capacity"), note: str(fd, "note") };
  return run(fd, (db, a) => addWorkspace(db, a, str(fd, "eventId"), v), "Çalışma alanı eklendi.", v);
}

export async function deleteWorkspaceAction(_: FormState, fd: FormData) {
  return run(fd, (db, a) => deleteWorkspace(db, a, str(fd, "eventId"), str(fd, "id")), "Çalışma alanı kaldırıldı; takımları boşa çıktı.", undefined, ["/takim"]);
}

export async function assignWorkspaceAction(_: FormState, fd: FormData) {
  return run(fd, (db, a) => assignWorkspace(db, a, str(fd, "eventId"), str(fd, "teamId"), str(fd, "workspaceId") || null), "Yer kaydedildi.", undefined, ["/takim"]);
}

export async function autoAssignAction(_: FormState, fd: FormData) {
  return run(fd, (db, a) => autoAssignWorkspaces(db, a, str(fd, "eventId")),
    (r) => { const x = r as { placed: number; left: number }; return `${x.placed} takım yerleşti.${x.left ? ` ${x.left} takıma yer kalmadı.` : ""}`; }, undefined, ["/takim"]);
}

export async function createStaffTaskAction(_: FormState, fd: FormData) {
  const v = { title: str(fd, "title"), note: str(fd, "note"), assigneeId: str(fd, "assigneeId"), dueAt: str(fd, "dueAt") };
  return run(fd, (db, a) => createStaffTask(db, a, str(fd, "eventId"), v), "Görev eklendi.", v, ["/panel"]);
}

export async function setStaffTaskStatusAction(_: FormState, fd: FormData) {
  return run(fd, (db, a) => setStaffTaskStatus(db, a, str(fd, "taskId"), { status: str(fd, "status") }), "Durum güncellendi.", undefined, ["/panel"]);
}

export async function deleteStaffTaskAction(_: FormState, fd: FormData) {
  return run(fd, (db, a) => deleteStaffTask(db, a, str(fd, "eventId"), str(fd, "taskId")), "Görev silindi.", undefined, ["/panel"]);
}
