import { NextResponse, type NextRequest } from "next/server";
import { appOriginEnv } from "@/lib/app-origin";
import { buildCsp } from "@/lib/csp";

/** Her sayfa isteğine yeni nonce + CSP (NFR-SEC.5). API ve oyun dosyaları kendi başlıklarını verir. */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp({
    nonce,
    dev: process.env.NODE_ENV === "development",
    playOrigin: process.env.PLAY_ORIGIN,
    https: appOriginEnv().startsWith("https://"),
  });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|oyna|_next/static|_next/image|favicon.ico|fonts|art).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
