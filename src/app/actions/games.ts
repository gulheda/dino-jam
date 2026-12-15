"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { addGameMedia, finalizeGame, removeGameMedia, saveGameInfo, saveVersion, setPublished, unfinalizeGame } from "@/server/services/games";
import { getStore } from "@/server/storage";
import { GAME_LIMITS } from "@/lib/game-package";
import { VIDEO_MAX_BYTES } from "@/server/files/media";
import { toFormState, str, type FormState } from "./form-state";

const PAGE = "/takim/oyun";

async function run(back: string, paths: string[], fn: (db: Awaited<ReturnType<typeof getDb>>, actor: Awaited<ReturnType<typeof requireUser>>["actor"]) => Promise<unknown>, ok: string | ((r: unknown) => string), values?: Record<string, string>): Promise<FormState> {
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

const slot = (n: number) => `SLOT ${String(n).padStart(2, "0")}`;

const INFO_FIELDS = ["title", "description", "genre", "engine", "technologies", "howToPlay", "sourceUrl", "trailerUrl"] as const;

export async function saveGameInfoAction(_: FormState, fd: FormData) {
  const v: Record<string, string> = Object.fromEntries(INFO_FIELDS.map((k) => [k, str(fd, k)]));
  // Üye görevleri "role:<kullanıcı kimliği>" alanlarından gelir; kimlik sunucuda takım üyeliğiyle eşlenir.
  const roles: Record<string, string> = {};
  for (const [k, val] of fd.entries()) {
    if (k.startsWith("role:") && typeof val === "string") { roles[k.slice(5)] = val; v[k] = val; }
  }
  return run(PAGE, [PAGE, "/oyunlar"], (db, a) => saveGameInfo(db, a, str(fd, "teamId"), { ...v, roles }), "Oyun bilgisi kaydedildi.", v);
}

export async function addGameMediaAction(_: FormState, fd: FormData) {
  const kind = str(fd, "kind");
  const file = fd.get("file");
  let bytes: Uint8Array | undefined;
  if (file instanceof File && file.size > 0) {
    if (file.size > VIDEO_MAX_BYTES) return { error: "Formda düzeltilmesi gereken alanlar var.", fields: { file: ["Dosya en fazla 50 MB olabilir."] } };
    bytes = new Uint8Array(await file.arrayBuffer());
  }
  const label = kind === "cover" ? "Kapak" : kind === "trailer" ? "Tanıtım videosu" : "Ekran görüntüsü";
  return run(PAGE, [PAGE, "/oyunlar"], (db, a) => addGameMedia(db, a, str(fd, "teamId"), { kind }, bytes, getStore()), `${label} eklendi.`);
}

export async function removeGameMediaAction(_: FormState, fd: FormData) {
  return run(PAGE, [PAGE, "/oyunlar"], (db, a) => removeGameMedia(db, a, str(fd, "teamId"), str(fd, "mediaId"), getStore()), "Kaldırıldı.");
}

export async function saveVersionAction(_: FormState, fd: FormData) {
  const v = { notes: str(fd, "notes"), externalUrl: str(fd, "externalUrl") };
  const file = fd.get("file");
  let upload: { name: string; bytes: Uint8Array } | undefined;
  if (file instanceof File && file.size > 0) {
    if (file.size > GAME_LIMITS.maxUploadBytes) return { error: "Formda düzeltilmesi gereken alanlar var.", fields: { file: ["Paket en fazla 50 MB olabilir."] }, values: v };
    upload = { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
  }
  return run(PAGE, [PAGE, "/panel"], (db, a) => saveVersion(db, a, str(fd, "teamId"), v, upload, new Date(), getStore()),
    (r) => `${slot((r as { number: number }).number)} kaydedildi. SAVE GAME ✓`, v);
}

export async function finalizeGameAction(_: FormState, fd: FormData) {
  return run(PAGE, [PAGE, "/panel"], (db, a) => finalizeGame(db, a, str(fd, "teamId"), { versionId: str(fd, "versionId") }),
    (r) => `${slot((r as { number: number }).number)} kesinleşti. Organizatör onaylayınca yayına çıkar.`);
}

export async function unfinalizeGameAction(_: FormState, fd: FormData) {
  return run(PAGE, [PAGE, "/panel"], (db, a) => unfinalizeGame(db, a, str(fd, "teamId")), "Kesinleştirme geri alındı; yeni slot kaydedebilirsin.");
}

export async function setPublishedAction(_: FormState, fd: FormData) {
  const back = `/yonetim/etkinlikler/${str(fd, "eventId")}/oyunlar`;
  const publish = str(fd, "publish") === "1";
  return run(back, [back, `/oyunlar/${str(fd, "gameId")}`], (db, a) => setPublished(db, a, str(fd, "gameId"), publish), publish ? "Oyun yayında." : "Oyun yayından kaldırıldı.");
}
