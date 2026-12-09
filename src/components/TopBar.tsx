import Link from "next/link";
import { Dino } from "./ui/Dino";
import { Preferences } from "./ui/Preferences";

const LINKS = [
  ["/#etkinlik", "Etkinlik"], ["/harita", "Harita"], ["/oyunlar", "Oyunlar"],
  ["/arsiv", "Arşiv"], ["/sertifika", "Sertifika Doğrula"], ["/giris", "Giriş"],
] as const;

export function TopBar() {
  return (
    <header className="topbar">
      <div className="container topbar__inner">
        <Link href="/" className="topbar__logo" aria-label="DINO JAM ana sayfa">
          <Dino size={28} label="" /> DINO JAM
        </Link>
        <nav className="topbar__nav" aria-label="Ana menü">
          {LINKS.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
        </nav>
        <Preferences />
        <details className="topbar__index">
          <summary>INDEX</summary>
          <nav aria-label="Ana menü (mobil)">
            {LINKS.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
          </nav>
        </details>
      </div>
    </header>
  );
}
