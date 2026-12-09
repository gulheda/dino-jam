"use client";
import { useEffect, useState } from "react";
import { Dino } from "./Dino";

/** Sağ altta rehber Dino. Kapatılabilir; tercih tarayıcıda saklanır. */
export function DinoGuide({ message, id = "default" }: { message: string; id?: string }) {
  const key = `dino-guide-closed:${id}`;
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(localStorage.getItem(key) !== "1"), [key]);
  if (!open) return null;
  return (
    <aside className="dino-guide" aria-label="Rehberin Dino">
      <div className="dino-guide__bubble chamfer">
        <p className="dino-guide__tag">REHBERİN: DİNO</p>
        <p>{message}</p>
        <button className="dino-guide__close" onClick={() => { localStorage.setItem(key, "1"); setOpen(false); }} aria-label="Rehberi kapat">×</button>
      </div>
      <Dino pose="idle" size={56} label="Rehber Dino" />
    </aside>
  );
}
