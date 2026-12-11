"use client";

import { useState } from "react";

/** Doğrulama bağlantısını panoya kopyalar; pano yoksa bağlantıyı seçilebilir gösterir. */
export function CopyLink({ path, label = "Bağlantıyı kopyala" }: { path: string; label?: string }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  const url = typeof window === "undefined" ? path : `${window.location.origin}${path}`;
  return (
    <span className="copy-link">
      <button type="button" className="pixel-btn pixel-btn--secondary" onClick={async () => {
        try {
          await navigator.clipboard.writeText(`${window.location.origin}${path}`);
          setState("ok");
        } catch {
          setState("fail");
        }
      }}>{label}</button>
      <span role="status" className="copy-link__msg">
        {state === "ok" && "Kopyalandı."}
        {state === "fail" && <input readOnly className="field__input font-mono" value={url} aria-label="Doğrulama bağlantısı" onFocus={(e) => e.currentTarget.select()} />}
      </span>
    </span>
  );
}
