"use client";

import { useState } from "react";
import { useActionFormState } from "@/components/ui/Form";

/** Kriter başına 0–10 puan + canlı ağırlıklı puan (FR-04.2). */
export function ReviewScores({ criteria, initial }: { criteria: { name: string; weight: number }[]; initial: Record<string, number> | null }) {
  const state = useActionFormState();
  const [v, setV] = useState<Record<string, string>>(() =>
    Object.fromEntries(criteria.map((c) => [c.name, state.values?.[`score:${c.name}`] ?? (initial?.[c.name] !== undefined ? String(initial[c.name]) : "")])));
  const total = criteria.reduce((s, c) => s + ((Number(v[c.name]) || 0) / 10) * c.weight, 0);
  return (
    <div className="review-scores">
      {criteria.map((c, i) => {
        const err = state.fields?.[`score:${c.name}`];
        return (
          <div key={c.name} className="field review-scores__row">
            <label htmlFor={`sc-${i}`} className="field__label">{c.name} <span className="field__opt">· ağırlık %{c.weight}</span></label>
            <input id={`sc-${i}`} name={`score:${c.name}`} type="number" min={0} max={10} step={1} inputMode="numeric" required className="field__input"
              value={v[c.name]} onChange={(e) => setV((x) => ({ ...x, [c.name]: e.target.value }))}
              aria-invalid={err ? true : undefined} aria-describedby={err ? `sc-${i}-err` : undefined} />
            {err && <p id={`sc-${i}-err`} className="field__error">{err[0]}</p>}
          </div>
        );
      })}
      <p className="review-scores__total" aria-live="polite">Ağırlıklı puanın: <strong className="font-mono">{(Math.round(total * 10) / 10).toString().replace(".", ",")}</strong> / 100</p>
    </div>
  );
}
