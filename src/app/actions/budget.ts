"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import {
  addCatering, addEntry, addInventory, addSponsor, deleteCatering, deleteEntry, deleteInventory, deleteSponsor, updateInventory, updateSponsor,
} from "@/server/services/budget";
import { str, toFormState, type FormState } from "./form-state";

type Db = Awaited<ReturnType<typeof getDb>>;
type A = Awaited<ReturnType<typeof requireUser>>["actor"];

const page = (fd: FormData) => `/yonetim/etkinlikler/${str(fd, "eventId")}/butce`;
const pick = (fd: FormData, keys: string[]) => Object.fromEntries(keys.map((k) => [k, str(fd, k)]));

async function run(fd: FormData, fn: (db: Db, a: A) => Promise<unknown>, ok: string, values?: Record<string, string>): Promise<FormState> {
  const back = page(fd);
  const s = await requireUser(back);
  try { await fn(await getDb(), s.actor); } catch (err) { return toFormState(err, values); }
  revalidatePath(back);
  revalidatePath(`/yonetim/etkinlikler/${str(fd, "eventId")}/raporlar`);
  revalidatePath("/");
  return { ok };
}

const SPONSOR = ["name", "tier", "websiteUrl", "cash", "inKind", "isPublic"];
export async function addSponsorAction(_: FormState, fd: FormData) {
  const v = pick(fd, SPONSOR);
  return run(fd, (db, a) => addSponsor(db, a, str(fd, "eventId"), v), "Sponsor eklendi.", v);
}
export async function updateSponsorAction(_: FormState, fd: FormData) {
  const v = pick(fd, SPONSOR);
  return run(fd, (db, a) => updateSponsor(db, a, str(fd, "id"), v), "Sponsor güncellendi.", v);
}
export async function deleteSponsorAction(_: FormState, fd: FormData) {
  return run(fd, (db, a) => deleteSponsor(db, a, str(fd, "id")), "Sponsor silindi.");
}

export async function addEntryAction(_: FormState, fd: FormData) {
  const v = pick(fd, ["kind", "category", "title", "amount", "occurredOn", "sponsorId", "note"]);
  // Tek seçim kutusu "gider:venue" biçiminde tür ve kategoriyi birlikte taşır.
  if (!v.category) return { error: "Kayıtta düzeltilmesi gereken alanlar var.", fields: { category: ["Kategori seç."] }, values: v };
  const [kind, category] = v.category.split(":");
  return run(fd, (db, a) => addEntry(db, a, str(fd, "eventId"), { ...v, kind: kind ?? "", category: category ?? "" }), "Kayıt eklendi.", v);
}
export async function deleteEntryAction(_: FormState, fd: FormData) {
  return run(fd, (db, a) => deleteEntry(db, a, str(fd, "id")), "Kayıt silindi.");
}

export async function addInventoryAction(_: FormState, fd: FormData) {
  const v = pick(fd, ["name", "category", "quantity", "unit", "unitCost", "sponsorId", "responsibleId", "location"]);
  return run(fd, (db, a) => addInventory(db, a, str(fd, "eventId"), v), "Malzeme envantere eklendi.", v);
}
export async function updateInventoryAction(_: FormState, fd: FormData) {
  const v = pick(fd, ["status", "quantity", "responsibleId"]);
  return run(fd, (db, a) => updateInventory(db, a, str(fd, "id"), v), "Malzeme güncellendi.", v);
}
export async function deleteInventoryAction(_: FormState, fd: FormData) {
  return run(fd, (db, a) => deleteInventory(db, a, str(fd, "id")), "Malzeme silindi.");
}

export async function addCateringAction(_: FormState, fd: FormData) {
  const v = pick(fd, ["servedAt", "meal", "headcount", "unitCost", "supplier", "sponsorId", "note"]);
  return run(fd, (db, a) => addCatering(db, a, str(fd, "eventId"), v), "İkram planına eklendi.", v);
}
export async function deleteCateringAction(_: FormState, fd: FormData) {
  return run(fd, (db, a) => deleteCatering(db, a, str(fd, "id")), "İkram kaydı silindi.");
}
