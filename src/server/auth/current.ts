import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getDb } from "../db/client";
import { getSession, type SessionInfo } from "../services/auth";
import { can, type Action } from "./can";
import { SESSION_COOKIE, SESSION_TTL_MS } from "./policy";

export async function currentSession(): Promise<SessionInfo | null> {
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  return getSession(await getDb(), raw);
}

/** Oturum yoksa girişe yönlendirir; şifre değişimi zorunluysa önce oraya. */
export async function requireUser(nextPath = "/panel", { allowMustChange = false } = {}): Promise<SessionInfo> {
  const s = await currentSession();
  if (!s) redirect(`/giris?next=${encodeURIComponent(nextPath)}`);
  if (s.user.mustChangePassword && !allowMustChange) redirect("/sifre-degistir");
  return s;
}

/** Yetkisiz kullanıcı sayfanın varlığını öğrenmesin diye 404. */
export async function requireCan(action: Action, nextPath: string, resource?: { eventId: string }) {
  const s = await requireUser(nextPath);
  if (!can(s.actor, action, resource)) notFound();
  return s;
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export async function readSessionCookie() {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Açık yönlendirmeyi önler: yalnızca site içi mutlak yol. */
export function safeNext(v: FormDataEntryValue | string | null | undefined, fallback = "/panel") {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") ? s : fallback;
}
