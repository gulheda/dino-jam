"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { addAward, castVote, deleteAward, saveJuryScore, setResultsSchedule } from "@/server/services/jury";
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

export async function saveJuryScoreAction(_: FormState, fd: FormData) {
  const gameId = str(fd, "gameId");
  const scores: Record<string, string> = {};
  const values: Record<string, string> = { feedback: str(fd, "feedback") };
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("score:") && typeof v === "string") { scores[k.slice(6)] = v; values[k] = v; }
  }
  const submit = str(fd, "intent") === "submit";
  return run(`/juri/${gameId}`, [`/juri/${gameId}`, "/juri"], (db, a) => saveJuryScore(db, a, gameId, { scores, feedback: values.feedback, submit }),
    submit ? "Puan gönderildi. Sonuçlar açıklanana kadar düzeltebilirsin." : "Taslak kaydedildi; sonuca sayılması için göndermeyi unutma.", values);
}

const admin = (fd: FormData) => `/yonetim/etkinlikler/${str(fd, "eventId")}/juri`;

export async function setResultsScheduleAction(_: FormState, fd: FormData) {
  const v = { resultsRevealAt: str(fd, "resultsRevealAt"), votingClosesAt: str(fd, "votingClosesAt") };
  return run(admin(fd), [admin(fd)], (db, a) => setResultsSchedule(db, a, str(fd, "eventId"), v), "Takvim kaydedildi.", v);
}

export async function addAwardAction(_: FormState, fd: FormData) {
  const v = { name: str(fd, "name"), kind: str(fd, "kind"), rank: str(fd, "rank"), criterion: str(fd, "criterion"), gameId: str(fd, "gameId") };
  return run(admin(fd), [admin(fd)], (db, a) => addAward(db, a, str(fd, "eventId"), v), "Ödül eklendi.", v);
}

export async function deleteAwardAction(_: FormState, fd: FormData) {
  return run(admin(fd), [admin(fd)], (db, a) => deleteAward(db, a, str(fd, "awardId")), "Ödül silindi.");
}

export async function castVoteAction(_: FormState, fd: FormData) {
  const gameId = str(fd, "gameId");
  return run(`/oyunlar/${gameId}`, [`/oyunlar/${gameId}`, "/oyunlar"], (db, a) => castVote(db, a, gameId), "Oyun kaydedildi. Teşekkürler!");
}
