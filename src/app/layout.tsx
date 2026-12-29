import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "@fontsource/pixelify-sans/400.css";
import "@fontsource/pixelify-sans/700.css";
import "@fontsource/silkscreen/400.css";
import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/600.css";
import "@fontsource/jetbrains-mono/700.css";
import "@/styles/globals.css";
import { ScrollDino } from "@/components/scene/ScrollDino";

export const metadata: Metadata = {
  title: { default: "DINO JAM · BAÜN Oyun Geliştirme Kampı", template: "%s · DINO JAM" },
  description: "Balıkesir Üniversitesi oyun geliştirme kampı ve Game Jam: başvurudan arşive tek platform.",
};

export const viewport: Viewport = { themeColor: "#0B1A3A", width: "device-width", initialScale: 1 };

/**
 * Tema ve hareket tercihini ilk boyamadan önce uygular (yanıp sönmeyi önler).
 * Açılış sekme başına bir kez oynar: her ana sayfa yüklemesinde (çıkış, yenileme) ~7 sn tüm düğmeleri kaplıyordu.
 */
const prefsScript = `try{var d=document.documentElement,t=localStorage.getItem("theme"),m=localStorage.getItem("motion");d.dataset.theme=t||"night";d.dataset.motion=m||(matchMedia("(prefers-reduced-motion: reduce)").matches?"off":"on");if(location.pathname==="/"&&d.dataset.motion==="on"&&!sessionStorage.getItem("introSeen")){sessionStorage.setItem("introSeen","1");d.dataset.intro="play"}}catch(e){}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Proxy'nin ürettiği nonce: satır içi tercih betiği CSP altında yalnızca bununla çalışır.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="tr" data-theme="night" data-motion="on" suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: prefsScript }} />
      </head>
      <body>
        <a href="#icerik" className="skip-link">İçeriğe atla</a>
        {children}
        <ScrollDino />
      </body>
    </html>
  );
}
