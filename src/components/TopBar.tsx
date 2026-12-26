import Link from "next/link";
import { Dino } from "./ui/Dino";
import { Preferences } from "./ui/Preferences";
import { currentSession } from "@/server/auth/current";

const LINKS = [
  ["/#etkinlik", "Etkinlik"], ["/harita", "Harita"], ["/oyunlar", "Oyunlar"],
  ["/arsiv", "Arşiv"], ["/sertifika", "Sertifika Doğrula"],
] as const;

export async function TopBar() {
  // Giriş yapmış kişiye "Giriş" yerine kendi paneli gösterilir.
  const links = [...LINKS, (await currentSession()) ? ["/panel", "Panel"] as const : ["/giris", "Giriş"] as const];
  return (
    <header className="topbar">
      <div className="container topbar__inner">
        <Link href="/" className="topbar__logo" aria-label="DINO JAM ana sayfa">
          <Dino size={28} label="" /> DINO JAM
        </Link>
        <nav className="topbar__nav" aria-label="Ana menü">
          {links.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
        </nav>
        <Preferences />
        <details className="topbar__index">
          <summary>INDEX</summary>
          <nav aria-label="Ana menü (mobil)">
            {links.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
          </nav>
        </details>
      </div>
    </header>
  );
}
