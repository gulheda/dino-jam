"use client";

import { ListEditor } from "./ListEditor";

/** Jüri kriterleri: canlı ağırlık toplamı (AT-15 sunucuda da uygulanır). */
export function JuryCriteriaEditor({ initial, disabled }: { initial: { name: string; weight: number }[]; disabled: boolean }) {
  return (
    <ListEditor addLabel="Kriter ekle" disabled={disabled} max={12}
      columns={[{ key: "name", label: "Kriter", type: "text", width: "240px" }, { key: "weight", label: "Ağırlık", type: "number", width: "110px" }]}
      initial={initial.map((c) => ({ name: c.name, weight: String(c.weight) }))}
      footer={(rows) => {
        const total = rows.reduce((s, r) => s + (Number(r.weight) || 0), 0);
        return <p className={total === 100 ? "jury-total is-ok" : "jury-total is-bad"} aria-live="polite">Toplam: <strong>{total}</strong> / 100{total !== 100 && " — toplam tam 100 olmalı"}</p>;
      }} />
  );
}
