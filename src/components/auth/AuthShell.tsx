import type { ReactNode } from "react";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { HudCard } from "@/components/ui/HudCard";

type Pose = "idle" | "look" | "jump" | "scratch";

/** SCR-04 ortak düzen: sahne kesiti + Dino solda, tek HudCard form sağda. */
export function AuthShell({ eyebrow, title, pose = "idle", children, footer }: {
  eyebrow: string; title: string; pose?: Pose; children: ReactNode; footer?: ReactNode;
}) {
  return (
    <>
      <TopBar />
      <main id="icerik" className="auth">
        <div className="auth__scene" aria-hidden="true">
          <img className="scene-img" src="/art/scene-back.png" alt="" width={720} height={330} />
          <img className="scene-img" src="/art/scene-front.png" alt="" width={720} height={330} />
          <img className="floor-img" src="/art/scene-floor.png" alt="" width={720} height={72} />
          <div className="auth__dino"><Dino pose={pose} size={112} label="" /></div>
        </div>
        <div className="auth__panel">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="auth__title">{title}</h1>
          <HudCard>{children}</HudCard>
          {footer && <div className="auth__footer">{footer}</div>}
        </div>
      </main>
    </>
  );
}

/** Geçersiz/kullanılmış bağlantı için boş durum. */
export function InvalidLink({ retryHref = "/sifremi-unuttum" }: { retryHref?: string }) {
  return (
    <div className="empty">
      <Dino pose="look" size={56} label="Etrafa bakan Dino" />
      <p>Bu bağlantı geçersiz, süresi dolmuş ya da daha önce kullanılmış.</p>
      <a className="pixel-btn pixel-btn--secondary" href={retryHref}>Yeni bağlantı iste</a>
    </div>
  );
}
