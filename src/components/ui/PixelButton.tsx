import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "danger";

export function PixelButton({ variant = "primary", href, children, className = "", ...rest }:
  { variant?: Variant; href?: string; children: ReactNode } & ComponentProps<"button">) {
  const cls = `pixel-btn pixel-btn--${variant} ${className}`;
  if (href) return <Link href={href} className={cls}>{children}</Link>;
  return <button className={cls} {...rest}>{children}</button>;
}
