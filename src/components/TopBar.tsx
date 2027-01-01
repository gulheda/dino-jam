import Link from "next/link";
import { Dino } from "./ui/Dino";
import { Preferences } from "./ui/Preferences";
import { logoutAction } from "@/app/actions/auth";
import { currentSession } from "@/server/auth/current";

const LINKS = [
  ["/#etkinlik", "Etkinlik"], ["/oyunlar", "Oyunlar"],
  ["/arsiv", "Arşiv"], ["/sertifika", "Sertifika Doğrula"],
] as const;

export async function TopBar() {
  // Giriş yapmış kişiye "Giriş" yerine kendi paneli gösterilir.
  const session = await currentSession();
  const links = [...LINKS, session ? ["/panel", "Panel"] as const : ["/giris", "Giriş"] as const];
  // Çıkış her sayfada: tek yer burası (panel çubuğunda ayrıca yok).
  const logout = session && <form action={logoutAction} className="topbar__logout"><button type="submit">Çıkış</button></form>;
  return (
    <header className="topbar">
      <div className="container topbar__inner">
        {/* Ana sayfa tam önceden yüklenir: geçişte yükleme ekranı çıkmaz, Dino beklemeden başlığa zıplar */}
        <Link href="/" prefetch className="topbar__logo" aria-label="DINO JAM ana sayfa">
          <Dino size={28} label="" /> DINO JAM
        </Link>
        <nav className="topbar__nav" aria-label="Ana menü">
          {links.map(([href, label]) => <Link key={href} href={href} prefetch={href.startsWith("/#") || undefined}>{label}</Link>)}
          {logout}
        </nav>
        <Preferences />
        <details className="topbar__index">
          <summary>INDEX</summary>
          <nav aria-label="Ana menü (mobil)">
            {links.map(([href, label]) => <Link key={href} href={href} prefetch={href.startsWith("/#") || undefined}>{label}</Link>)}
            {logout}
            <Preferences />
          </nav>
        </details>
      </div>
    </header>
  );
}
