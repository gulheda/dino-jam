import { headers } from "next/headers";
import { appOriginEnv } from "@/lib/app-origin";

/**
 * Belgeye basılan doğrulama adresinin kökü. Canlıda APP_ORIGIN kullanılır (Host başlığıyla oynanarak
 * başka alan adına QR üretilmesin); yoksa istek başlıklarından türetilir.
 */
export async function requestOrigin() {
  const fixed = appOriginEnv();
  if (fixed) return fixed;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}
