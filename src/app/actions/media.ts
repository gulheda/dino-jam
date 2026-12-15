"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { VIDEO_MAX_BYTES } from "@/server/files/media";
import { addComment, deleteMedia, moderateMedia, reportMedia, setCommentHidden, setMediaVisibility, toggleLike, untagMe, uploadMedia } from "@/server/services/media";
import { getStore } from "@/server/storage";
import { str, toFormState, type FormState } from "./form-state";

type Db = Awaited<ReturnType<typeof getDb>>;
type A = Awaited<ReturnType<typeof requireUser>>["actor"];

async function run(back: string, fn: (db: Db, a: A) => Promise<{ eventId: string } | unknown>, ok: string | ((r: unknown) => string), paths: string[], values?: Record<string, string>): Promise<FormState> {
  const s = await requireUser(back);
  let r: unknown;
  try { r = await fn(await getDb(), s.actor); } catch (err) { return toFormState(err, values); }
  for (const p of paths) revalidatePath(p);
  return { ok: typeof ok === "string" ? ok : ok(r) };
}

const mod = (fd: FormData) => `/yonetim/etkinlikler/${str(fd, "eventId")}/medya`;

export async function uploadMediaAction(_: FormState, fd: FormData) {
  const v = { caption: str(fd, "caption"), album: str(fd, "album"), tags: str(fd, "tags"), visibility: str(fd, "visibility") || "public" };
  const people = fd.getAll("people").filter((x): x is string => typeof x === "string");
  const teams = fd.getAll("teams").filter((x): x is string => typeof x === "string");
  const file = fd.get("file");
  let bytes: Uint8Array | undefined;
  if (file instanceof File && file.size > 0) {
    if (file.size > VIDEO_MAX_BYTES) return { error: "Dosya kabul edilmedi.", fields: { file: ["Dosya en fazla 50 MB olabilir."] }, values: v };
    bytes = new Uint8Array(await file.arrayBuffer());
  }
  return run("/medya", (db, a) => uploadMedia(db, a, str(fd, "eventId"), { ...v, people, teams }, bytes, getStore()),
    (r) => ((r as { status: string }).status === "approved" ? "Paylaşıldı; duvarda." : "Paylaşım alındı. Organizatör onaylayınca duvarda görünecek."),
    ["/medya", mod(fd)], v);
}

export async function toggleLikeAction(_: FormState, fd: FormData) {
  const id = str(fd, "mediaId");
  return run(`/medya/${id}`, (db, a) => toggleLike(db, a, id), (r) => ((r as { liked: boolean }).liked ? "Beğendin." : "Beğeni geri alındı."), ["/medya", `/medya/${id}`]);
}

export async function commentAction(_: FormState, fd: FormData) {
  const id = str(fd, "mediaId");
  const v = { body: str(fd, "body") };
  return run(`/medya/${id}`, (db, a) => addComment(db, a, id, v), "Yorumun eklendi.", ["/medya", `/medya/${id}`], v);
}

export async function hideCommentAction(_: FormState, fd: FormData) {
  const id = str(fd, "mediaId");
  const hidden = str(fd, "hidden") !== "false";
  return run(`/medya/${id}`, (db, a) => setCommentHidden(db, a, str(fd, "commentId"), hidden), hidden ? "Yorum gizlendi." : "Yorum yeniden görünür.", ["/medya", `/medya/${id}`]);
}

export async function reportAction(_: FormState, fd: FormData) {
  const id = str(fd, "mediaId");
  const v = { reason: str(fd, "reason") };
  return run(`/medya/${id}`, (db, a) => reportMedia(db, a, id, v), "Şikâyetin alındı; moderatör inceleyecek. Teşekkürler.", ["/medya", `/medya/${id}`], v);
}

export async function moderateAction(_: FormState, fd: FormData) {
  const id = str(fd, "mediaId");
  const v = { decision: str(fd, "decision"), reason: str(fd, "reason") };
  const labels: Record<string, string> = { approved: "Onaylandı; duvarda.", rejected: "Reddedildi.", hidden: "Gizlendi." };
  return run(mod(fd), (db, a) => moderateMedia(db, a, id, v), (r) => labels[(r as { status: string }).status] ?? "Kaydedildi.", [mod(fd), "/medya", `/medya/${id}`, "/medya/canli"], v);
}

export async function deleteMediaAction(_: FormState, fd: FormData) {
  const id = str(fd, "mediaId");
  const s = await requireUser(`/medya/${id}`);
  try { await deleteMedia(await getDb(), s.actor, id, getStore()); } catch (err) { return toFormState(err); }
  revalidatePath("/medya");
  redirect("/medya?silindi=1");
}

export async function setVisibilityAction(_: FormState, fd: FormData) {
  const id = str(fd, "mediaId");
  const v = { visibility: str(fd, "visibility") };
  return run(`/medya/${id}`, (db, a) => setMediaVisibility(db, a, id, v),
    (r) => ((r as { visibility: string }).visibility === "event" ? "Artık yalnızca etkinlik üyeleri görüyor." : "Artık herkese açık."), ["/medya", `/medya/${id}`, "/medya/canli"], v);
}

export async function untagMeAction(_: FormState, fd: FormData) {
  const id = str(fd, "mediaId");
  return run(`/medya/${id}`, (db, a) => untagMe(db, a, id), "Etiketin kaldırıldı.", ["/medya", `/medya/${id}`]);
}
