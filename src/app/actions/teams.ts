"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { commitTeams, moveMember, resetTeams, setSkill } from "@/server/services/teams";
import { ValidationError } from "@/server/errors";
import { toFormState, str, type FormState } from "./form-state";

const page = (id: string) => `/yonetim/etkinlikler/${id}/takimlar`;

async function run(fd: FormData, fn: (db: Awaited<ReturnType<typeof getDb>>, actor: Awaited<ReturnType<typeof requireUser>>["actor"]) => Promise<unknown>, ok: string, values?: Record<string, string>): Promise<FormState> {
  const eventId = str(fd, "eventId");
  const s = await requireUser(page(eventId));
  try {
    await fn(await getDb(), s.actor);
  } catch (err) {
    return toFormState(err, values);
  }
  revalidatePath(page(eventId));
  revalidatePath("/takim");
  return { ok };
}

export async function commitTeamsAction(_: FormState, fd: FormData) {
  return run(fd, (db, a) => commitTeams(db, a, str(fd, "eventId"), Number(str(fd, "seed"))), "Takımlar kaydedildi; üyeler takım üslerini görebilir.");
}
export async function resetTeamsAction(_: FormState, fd: FormData) {
  const v = { reason: str(fd, "reason") };
  return run(fd, async (db, a) => {
    if (fd.get("confirm") !== "on") throw new ValidationError("Onay kutusunu işaretle.", { confirm: ["Takımların silineceğini onayla."] });
    await resetTeams(db, a, str(fd, "eventId"), v.reason);
  }, "Takımlar sıfırlandı; geçmiş korunuyor.", v);
}
export async function moveMemberAction(_: FormState, fd: FormData) {
  const v = { reason: str(fd, "reason"), to: str(fd, "to") };
  if (!v.to) return { error: "Hedef seç.", fields: { to: ["Bir takım ya da “Takımdan çıkar” seç."] }, values: v };
  return run(fd, (db, a) => moveMember(db, a, str(fd, "eventId"), str(fd, "userId"), v.to === "none" ? null : v.to, v.reason), "Değişiklik kaydedildi.", v);
}
export async function setSkillAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireUser("/panel");
  try {
    await setSkill(await getDb(), s.actor, str(fd, "eventId"), s.user.id, str(fd, "skill"));
  } catch (err) {
    return toFormState(err, { skill: str(fd, "skill") });
  }
  revalidatePath("/panel");
  return { ok: "Jam rolün kaydedildi." };
}
