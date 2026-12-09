"use client";

import { useState } from "react";
import { useActionFormState } from "@/components/ui/Form";

export type Column = {
  key: string; label: string;
  type: "text" | "textarea" | "datetime" | "number" | "select" | "checkbox" | "tags";
  options?: [string, string][]; width?: string; placeholder?: string;
};
type Row = Record<string, string | boolean>;

/** ISO → datetime-local (tarayıcının saat diliminde). */
export const toLocalInput = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : "");

/**
 * Satır düzenleyici (aşamalar, SSS, form alanları, jüri kriterleri). Satırlar tek gizli JSON alanıyla
 * (`payload`) gönderilir; tüm doğrulama sunucuda. Satır hataları `fields[index]` ile gelir.
 */
export function ListEditor({ columns, initial, name = "payload", addLabel = "Satır ekle", footer, disabled = false, max = 30 }: {
  columns: Column[]; initial: Row[]; name?: string; addLabel?: string; disabled?: boolean; max?: number;
  footer?: (rows: Row[]) => React.ReactNode;
}) {
  const state = useActionFormState();
  const blank = () => Object.fromEntries(columns.map((c) => [c.key, c.type === "checkbox" ? false : c.type === "select" ? c.options?.[0]?.[0] ?? "" : ""])) as Row;
  const [rows, setRows] = useState<Row[]>(() => initial.map((r) => Object.fromEntries(columns.map((c) => {
    const v = r[c.key];
    if (c.type === "datetime") return [c.key, toLocalInput(typeof v === "string" ? v : "")];
    return [c.key, v ?? (c.type === "checkbox" ? false : "")];
  }))));

  const set = (i: number, k: string, v: string | boolean) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const move = (i: number, d: -1 | 1) => setRows((rs) => {
    const j = i + d;
    if (j < 0 || j >= rs.length) return rs;
    const c = rs.slice(); [c[i], c[j]] = [c[j]!, c[i]!]; return c;
  });
  const payload = rows.map((r) => Object.fromEntries(columns.map((c) => {
    const v = r[c.key];
    if (c.type === "datetime") return [c.key, fromLocalInput(String(v))];
    if (c.type === "number") return [c.key, v === "" ? null : Number(v)];
    if (c.type === "tags") return [c.key, String(v).split(",").map((x) => x.trim()).filter(Boolean)];
    return [c.key, v];
  })));

  return (
    <div className="list-editor">
      <input type="hidden" name={name} value={JSON.stringify(payload)} />
      {rows.length === 0 ? <p className="field__help">Henüz satır yok.</p> : (
        <ol className="list-editor__rows">
          {rows.map((r, i) => {
            const err = state.fields?.[String(i)];
            return (
              <li key={i} className={`list-editor__row ${err ? "has-error" : ""}`}>
                <div className="list-editor__cells">
                  {columns.map((c) => {
                    const id = `${name}-${i}-${c.key}`;
                    const v = r[c.key];
                    return (
                      <div key={c.key} className={`field list-editor__cell list-editor__cell--${c.type}`} style={c.width ? { flexBasis: c.width } : undefined}>
                        <label htmlFor={id} className="field__label">{c.label}</label>
                        {c.type === "textarea" ? <textarea id={id} className="field__input" rows={2} value={String(v)} placeholder={c.placeholder} onChange={(e) => set(i, c.key, e.target.value)} />
                          : c.type === "select" ? <select id={id} className="field__input" value={String(v)} onChange={(e) => set(i, c.key, e.target.value)}>{c.options!.map(([ov, ol]) => <option key={ov} value={ov}>{ol}</option>)}</select>
                          : c.type === "checkbox" ? <input id={id} type="checkbox" className="list-editor__check" checked={!!v} onChange={(e) => set(i, c.key, e.target.checked)} />
                          : <input id={id} className="field__input" type={c.type === "datetime" ? "datetime-local" : c.type === "number" ? "number" : "text"} value={String(v)} placeholder={c.placeholder} onChange={(e) => set(i, c.key, e.target.value)} />}
                      </div>
                    );
                  })}
                </div>
                <div className="list-editor__tools">
                  <button type="button" className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`${i + 1}. satırı yukarı taşı`}>↑</button>
                  <button type="button" className="icon-btn" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label={`${i + 1}. satırı aşağı taşı`}>↓</button>
                  <button type="button" className="icon-btn icon-btn--danger" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} aria-label={`${i + 1}. satırı sil`}>✕</button>
                </div>
                {err && <p className="field__error list-editor__err">{err[0]}</p>}
              </li>
            );
          })}
        </ol>
      )}
      {footer?.(rows)}
      {!disabled && rows.length < max && <button type="button" className="pixel-btn pixel-btn--secondary" onClick={() => setRows((rs) => [...rs, blank()])}>+ {addLabel}</button>}
    </div>
  );
}

/** Tarih alanı: görünür datetime-local, gönderilen değer saat dilimli ISO. */
export function DateTimeField({ name, label, initial, required = false, help }: { name: string; label: string; initial: string | null; required?: boolean; help?: string }) {
  const state = useActionFormState();
  const [v, setV] = useState(() => toLocalInput(state.values?.[name] ?? initial));
  const err = state.fields?.[name];
  return (
    <div className="field">
      <label htmlFor={`dt-${name}`} className="field__label">{label}{!required && <span className="field__opt"> (isteğe bağlı)</span>}</label>
      <input id={`dt-${name}`} type="datetime-local" className="field__input" value={v} onChange={(e) => setV(e.target.value)}
        aria-invalid={err ? true : undefined} aria-describedby={err ? `dt-${name}-err` : undefined} />
      <input type="hidden" name={name} value={fromLocalInput(v)} />
      {help && <p className="field__help">{help}</p>}
      {err && <p id={`dt-${name}-err`} className="field__error">{err[0]}</p>}
    </div>
  );
}
