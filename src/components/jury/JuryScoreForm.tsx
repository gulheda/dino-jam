"use client";

import { useState } from "react";
import { saveJuryScoreAction } from "@/app/actions/jury";
import { ActionForm, SubmitButton, useActionFormState } from "@/components/ui/Form";
import { weightedTotal, type Criterion } from "@/lib/results";

function ScoreInput({ c, value, onChange, disabled }: { c: Criterion; value: string; onChange: (v: string) => void; disabled: boolean }) {
  const state = useActionFormState();
  const err = state.fields?.[`score:${c.name}`];
  const id = `score-${c.name}`;
  return (
    <div className="field jury-score">
      <label htmlFor={id} className="field__label">{c.name} <span className="field__opt">· ağırlık %{c.weight}</span></label>
      <div className="jury-score__row">
        <input id={id} name={`score:${c.name}`} type="range" min={0} max={10} step={1} value={value === "" ? 0 : value} disabled={disabled}
          onChange={(e) => onChange(e.target.value)} aria-describedby={err ? `${id}-err` : undefined} aria-valuetext={`${value || 0} / 10`} className="jury-score__range" />
        <output htmlFor={id} className="jury-score__value">{value === "" ? "–" : value}</output>
      </div>
      {err && <p id={`${id}-err`} className="field__error">{err[0]}</p>}
    </div>
  );
}

/** SCR-15 puan formu: canlı ağırlıklı toplam, taslak/gönder. */
export function JuryScoreForm({ gameId, criteria, initial, feedback, disabled }: {
  gameId: string; criteria: Criterion[]; initial: Record<string, number> | null; feedback: string; disabled: boolean;
}) {
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(criteria.map((c) => [c.name, initial?.[c.name] !== undefined ? String(initial[c.name]) : "5"])));
  const total = weightedTotal(Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, Number(v) || 0])), criteria);
  return (
    <ActionForm action={saveJuryScoreAction} hidden={{ gameId }} disabled={disabled}>
      {criteria.map((c) => <ScoreInput key={c.name} c={c} value={vals[c.name] ?? ""} disabled={disabled} onChange={(v) => setVals((s) => ({ ...s, [c.name]: v }))} />)}
      <p className="jury-total is-ok" aria-live="polite">Ağırlıklı toplam: <strong>{total.toFixed(1)}</strong> / 100</p>
      <div className="field">
        <label htmlFor="feedback" className="field__label">Takıma geri bildirim <span className="field__opt">(isteğe bağlı, isimsiz gider)</span></label>
        <textarea id="feedback" name="feedback" className="field__input" rows={4} maxLength={2000} defaultValue={feedback} />
        <p className="field__help">Sonuçlar açıklanınca takım görür; adın gösterilmez.</p>
      </div>
      <div className="jury-actions">
        <SubmitButton name="intent" value="draft" variant="secondary" pendingText="Kaydediliyor…">Taslak kaydet</SubmitButton>
        <SubmitButton name="intent" value="submit" pendingText="Gönderiliyor…">Puanı gönder</SubmitButton>
      </div>
    </ActionForm>
  );
}
