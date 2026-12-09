"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { currentSession, requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { AppError } from "@/server/errors";
import { checkIn, createSession, deleteSession, issueQr, markAttendance } from "@/server/services/attendance";
import { toFormState, str, type FormState } from "./form-state";

type Result<T> = { ok: true; data: T } | { ok: false; error: string; code?: string };

function fail(err: unknown): { ok: false; error: string; code?: string } {
  if (err instanceof AppError) return { ok: false, error: err.message, code: err.code };
  console.error("Yoklama işlemi başarısız", err instanceof Error ? err.name : "unknown");
  return { ok: false, error: "Bir şeyler ters gitti. Biraz sonra tekrar dene." };
}

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function createSessionAction(_: FormState, fd: FormData): Promise<FormState> {
  const eventId = str(fd, "eventId");
  const s = await requireUser(`/yonetim/etkinlikler/${eventId}/yoklama`);
  const values = { title: str(fd, "title"), startsAt: str(fd, "startsAt"), endsAt: str(fd, "endsAt"), location: str(fd, "location"), instructorEmail: str(fd, "instructorEmail") };
  try {
    await createSession(await getDb(), s.actor, eventId, values);
  } catch (err) {
    return toFormState(err, values);
  }
  revalidatePath(`/yonetim/etkinlikler/${eventId}/yoklama`);
  return { ok: `"${values.title.trim()}" oturumu eklendi.` };
}

export async function deleteSessionAction(_: FormState, fd: FormData): Promise<FormState> {
  const eventId = str(fd, "eventId");
  const s = await requireUser(`/yonetim/etkinlikler/${eventId}/yoklama`);
  try {
    await deleteSession(await getDb(), s.actor, str(fd, "sessionId"));
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath(`/yonetim/etkinlikler/${eventId}/yoklama`);
  return { ok: "Oturum silindi." };
}

/** SCR-09 göster: yeni kod + ekrana basılacak SVG. */
export async function issueQrAction(sessionId: string): Promise<Result<{ svg: string; url: string; expiresAt: number; ttlSeconds: number }>> {
  const s = await currentSession();
  if (!s) return { ok: false, error: "Oturumun kapanmış; yeniden giriş yap.", code: "auth" };
  try {
    const qr = await issueQr(await getDb(), s.actor, sessionId);
    const url = `${await origin()}/yoklama?k=${qr.code}`;
    const svg = await QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
    return { ok: true, data: { svg, url, expiresAt: qr.expiresAt.getTime(), ttlSeconds: qr.ttlSeconds } };
  } catch (err) {
    return fail(err);
  }
}

export async function markAttendanceAction(sessionId: string, userId: string, status: string): Promise<Result<null>> {
  const s = await currentSession();
  if (!s) return { ok: false, error: "Oturumun kapanmış; yeniden giriş yap.", code: "auth" };
  try {
    await markAttendance(await getDb(), s.actor, sessionId, userId, status);
  } catch (err) {
    return fail(err);
  }
  revalidatePath(`/yoklama/oturum/${sessionId}`);
  return { ok: true, data: null };
}

/** SCR-09 okut: sayfa açılınca bir kez çağrılır. */
export async function checkInAction(code: string): Promise<Result<{ status: string; sessionTitle: string }>> {
  const s = await currentSession();
  if (!s) return { ok: false, error: "Önce giriş yapmalısın.", code: "auth" };
  try {
    const r = await checkIn(await getDb(), s.actor, code);
    return { ok: true, data: { status: r.status, sessionTitle: r.sessionTitle } };
  } catch (err) {
    return fail(err);
  }
}
