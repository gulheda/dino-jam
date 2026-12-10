"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { useActionFormState } from "@/components/ui/Form";
import { PIXEL_PALETTE, colorName } from "@/lib/creative";

/** Piksel palet seçici: 16 hazır kare (ok tuşlarıyla gezilir) + özel renk. Değer gizli alanla gönderilir. */
export function ColorSlot({ name, label, initial }: { name: string; label: string; initial?: string }) {
  const state = useActionFormState();
  const [value, setValue] = useState(() => (state.values?.[name] ?? initial ?? "").toUpperCase());
  const id = useId();
  const err = state.fields?.[name];
  const idx = PIXEL_PALETTE.findIndex(([h]) => h === value);
  const move = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = ({ ArrowRight: 1, ArrowDown: 8, ArrowLeft: -1, ArrowUp: -8 } as Record<string, number>)[e.key];
    if (!step) return;
    e.preventDefault();
    const n = (i + step + PIXEL_PALETTE.length) % PIXEL_PALETTE.length;
    setValue(PIXEL_PALETTE[n]![0]);
    (e.currentTarget.parentElement?.children[n] as HTMLElement | undefined)?.focus();
  };
  return (
    <fieldset className="color-slot" aria-describedby={err ? `${id}-err` : undefined}>
      <legend className="field__label">{label} <span className="field__opt">(isteğe bağlı)</span></legend>
      <div className="palette" role="radiogroup" aria-label={`${label} paleti`}>
        {PIXEL_PALETTE.map(([hex, nm], i) => (
          <button key={hex} type="button" role="radio" aria-checked={value === hex} aria-label={`${nm} ${hex}`}
            tabIndex={value === hex || (idx < 0 && i === 0) ? 0 : -1}
            className="palette__swatch" style={{ background: hex }} onClick={() => setValue(hex)} onKeyDown={(e) => move(e, i)} />
        ))}
      </div>
      <div className="color-slot__row">
        <span className="color-slot__preview" style={value ? { background: value } : undefined} aria-hidden="true" />
        <label className="color-slot__custom">
          Özel renk
          <input type="color" value={value || "#000000"} onChange={(e) => setValue(e.target.value.toUpperCase())} />
        </label>
        <output className="color-slot__hex" aria-live="polite">{value ? `${colorName(value)} · ${value}` : "Seçilmedi"}</output>
        {value && <button type="button" className="color-slot__clear" onClick={() => setValue("")}>Temizle</button>}
      </div>
      <input type="hidden" name={name} value={value} />
      {err && <p id={`${id}-err`} className="field__error">{err[0]}</p>}
    </fieldset>
  );
}
