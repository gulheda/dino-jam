"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { kickJobs } from "@/server/jobs-runner";
import { deleteAnnouncement, markAllRead, markRead, resetTemplate, saveAnnouncement, saveTemplate } from "@/server/services/notifications";
import { toFormState, str, type FormState } from "./form-state";

const admin = (fd: FormData) => `/yonetim/etkinlikler/${str(fd, "eventId")}/duyurular`;
const STATE_MSG = { draft: "Taslak kaydedildi; yayın zamanı vermedikçe kimse görmez.", scheduled: "Duyuru planlandı.", published: "Duyuru yayınlandı." } as const;

export async function saveAnnouncementAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireUser(admin(fd));
  const audience = fd.getAll("audience").map(String);
  const raw = {
    title: str(fd, "title"), body: str(fd, "body"), audience, isPublic: fd.get("isPublic") === "on", sendEmail: fd.get("sendEmail") === "on",
    publishedAt: str(fd, "publishedAt"), publishNow: str(fd, "intent") === "now",
  };
  const values = { title: raw.title, body: raw.body, audience: audience.join(","), publishedAt: raw.publishedAt, isPublic: raw.isPublic ? "on" : "", sendEmail: raw.sendEmail ? "on" : "" };
  let r;
  try {
    r = await saveAnnouncement(await getDb(), s.actor, str(fd, "eventId"), raw, str(fd, "id") || null);
  } catch (err) {
    return toFormState(err, values);
  }
  if (r.emailed) await kickJobs();
  revalidatePath(admin(fd)); revalidatePath("/bildirimler"); revalidatePath("/");
  const msg = `${STATE_MSG[r.state]}${r.emailed ? ` ${r.emailed} kişiye e-posta kuyruğa alındı.` : ""}`;
  if (str(fd, "id")) redirect(`${admin(fd)}?kayit=${encodeURIComponent(msg)}`);
  return { ok: msg };
}

export async function deleteAnnouncementAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireUser(admin(fd));
  try {
    await deleteAnnouncement(await getDb(), s.actor, str(fd, "id"));
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath(admin(fd)); revalidatePath("/");
  redirect(`${admin(fd)}?kayit=${encodeURIComponent("Duyuru silindi.")}`);
}

export async function markReadAction(fd: FormData) {
  const s = await requireUser("/bildirimler");
  await markRead(await getDb(), s.actor, str(fd, "id")).catch(() => undefined);
  revalidatePath("/bildirimler");
}

export async function markAllReadAction() {
  const s = await requireUser("/bildirimler");
  await markAllRead(await getDb(), s.actor);
  revalidatePath("/bildirimler");
}

const tpl = (fd: FormData) => `${admin(fd)}?sekme=sablonlar&sablon=${encodeURIComponent(str(fd, "key"))}`;

export async function saveTemplateAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireUser(tpl(fd));
  const values = { subject: str(fd, "subject"), body: str(fd, "body") };
  try {
    await saveTemplate(await getDb(), s.actor, str(fd, "eventId"), str(fd, "key"), values);
  } catch (err) {
    return toFormState(err, values);
  }
  revalidatePath(admin(fd));
  return { ok: "Şablon kaydedildi; bundan sonraki e-postalar bu metinle gider.", values };
}

export async function resetTemplateAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireUser(tpl(fd));
  try {
    await resetTemplate(await getDb(), s.actor, str(fd, "eventId"), str(fd, "key"));
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath(admin(fd));
  redirect(`${tpl(fd)}&kayit=${encodeURIComponent("Şablon varsayılana döndü.")}`);
}
