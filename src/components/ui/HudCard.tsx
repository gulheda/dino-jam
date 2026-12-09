import type { ReactNode } from "react";

export function HudCard({ title, badge, active = false, children, className = "", as: Tag = "section" }: {
  title?: ReactNode; badge?: ReactNode; active?: boolean; children: ReactNode; className?: string; as?: "section" | "article" | "li" | "div";
}) {
  return (
    <Tag className={`hud-card chamfer ${active ? "hud-card--active" : ""} ${className}`}>
      {(title || badge) && (
        <header className="hud-card__head">
          {title && <h3 className="hud-card__title">{title}</h3>}
          {badge}
        </header>
      )}
      <div className="hud-card__body">{children}</div>
    </Tag>
  );
}
