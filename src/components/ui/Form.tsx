"use client";

import { createContext, useActionState, useContext, useId, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/app/actions/form-state";

const Ctx = createContext<FormState>({});
/** ActionForm içindeki bileşenler için son sunucu yanıtı. */
export const useActionFormState = () => useContext(Ctx);

/** Server action'a bağlı form: genel hata/başarı uyarısı + alan hataları bağlamı. */
export function ActionForm({ action, children, className = "form", hidden = {}, replaceOnSuccess = false, disabled = false }: {
  action: (s: FormState, fd: FormData) => Promise<FormState>; children: ReactNode; className?: string;
  hidden?: Record<string, string>; replaceOnSuccess?: boolean; disabled?: boolean;
}) {
  const [state, formAction] = useActionState(action, {});
  if (state.ok && replaceOnSuccess) return <Alert tone="ok">{state.ok}</Alert>;
  return (
    <Ctx.Provider value={state}>
      <form action={formAction} className={className} noValidate>
        <fieldset disabled={disabled} className="form__fieldset">
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.ok && <Alert tone="ok">{state.ok}</Alert>}
        {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        {children}
        </fieldset>
      </form>
    </Ctx.Provider>
  );
}

export function Alert({ tone, children }: { tone: "error" | "ok" | "info"; children: ReactNode }) {
  return <p className={`alert alert--${tone}`} role={tone === "error" ? "alert" : "status"}>{children}</p>;
}

type FieldBase = { name: string; label: string; help?: string; required?: boolean; defaultValue?: string; disabled?: boolean };

function useField(name: string, help?: string, initial?: string) {
  const state = useContext(Ctx);
  const id = useId();
  const errors = state.fields?.[name];
  const describedBy = [help && `${id}-help`, errors?.length && `${id}-err`].filter(Boolean).join(" ") || undefined;
  const a11y = { id, name, "aria-invalid": errors?.length ? true : undefined, "aria-describedby": describedBy } as const;
  const foot = (
    <>
      {help && <p id={`${id}-help`} className="field__help">{help}</p>}
      {errors?.length ? <p id={`${id}-err`} className="field__error">{errors[0]}</p> : null}
    </>
  );
  return { id, a11y, foot, value: state.values?.[name] ?? initial };
}

const Label = ({ htmlFor, label, required }: { htmlFor: string; label: string; required: boolean }) => (
  <label htmlFor={htmlFor} className="field__label">{label}{!required && <span className="field__opt"> (isteğe bağlı)</span>}</label>
);

export function Field({ name, label, type = "text", autoComplete, help, required = true, inputMode, pattern, list, maxLength, min, max, defaultValue, disabled }: FieldBase & {
  type?: string; autoComplete?: string; inputMode?: "text" | "numeric" | "decimal" | "tel" | "email" | "url"; pattern?: string; list?: string; maxLength?: number; min?: number; max?: number;
}) {
  const { id, a11y, foot, value } = useField(name, help, defaultValue);
  return (
    <div className="field">
      <Label htmlFor={id} label={label} required={required} />
      <input {...a11y} type={type} autoComplete={autoComplete} required={required} inputMode={inputMode} pattern={pattern} list={list} maxLength={maxLength} min={min} max={max} disabled={disabled}
        defaultValue={type === "password" ? undefined : value} className="field__input" />
      {foot}
    </div>
  );
}

export function TextAreaField({ name, label, help, required = true, minLength, maxLength, defaultValue, disabled }: FieldBase & { minLength?: number; maxLength?: number }) {
  const { id, a11y, foot, value } = useField(name, help, defaultValue);
  return (
    <div className="field">
      <Label htmlFor={id} label={label} required={required} />
      <textarea {...a11y} required={required} disabled={disabled} minLength={minLength} maxLength={maxLength} rows={5} defaultValue={value} className="field__input" />
      {foot}
    </div>
  );
}

export function SelectField({ name, label, options, help, required = true, defaultValue, disabled }: FieldBase & { options: (string | [string, string])[] }) {
  const { id, a11y, foot, value } = useField(name, help, defaultValue);
  return (
    <div className="field">
      <Label htmlFor={id} label={label} required={required} />
      {/* key: React form sıfırlamasında select varsayılanı yeniden uygulanmaz; değer değişince yeniden kur. */}
      <select key={value ?? ""} {...a11y} required={required} disabled={disabled} defaultValue={value ?? ""} className="field__input">
        <option value="">Seç…</option>
        {options.map((o) => { const [v, l] = typeof o === "string" ? [o, o] : o; return <option key={v} value={v}>{l}</option>; })}
      </select>
      {foot}
    </div>
  );
}

export function CheckField({ name, label, help, required = true, children, defaultValue, disabled }: FieldBase & { children?: ReactNode }) {
  const { a11y, foot, value } = useField(name, help, defaultValue);
  return (
    <div className="field field--check">
      <label className="check">
        <input key={value ?? ""} {...a11y} type="checkbox" required={required} disabled={disabled} defaultChecked={value === "on"} />
        <span>{label}</span>
      </label>
      {children}
      {foot}
    </div>
  );
}

export function SubmitButton({ children, pendingText = "Kontrol ediliyor…", variant = "primary", name, value }: {
  children: ReactNode; pendingText?: string; variant?: "primary" | "secondary" | "danger"; name?: string; value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} className={`pixel-btn pixel-btn--${variant}`} disabled={pending} aria-busy={pending}>
      {pending ? pendingText : children}
    </button>
  );
}

export function FileField({ name, label, accept, help, required = true, disabled }: FieldBase & { accept: string }) {
  const { a11y, foot } = useField(name, help);
  return (
    <div className="field">
      <Label htmlFor={a11y.id} label={label} required={required} />
      <input {...a11y} type="file" accept={accept} required={required} disabled={disabled} className="field__input field__input--file" />
      {foot}
    </div>
  );
}

/** Tek bir girdiye bağlı olmayan alan hatası (ör. bir grup alanın ortak hatası). */
export function FieldError({ name }: { name: string }) {
  const errors = useContext(Ctx).fields?.[name];
  return errors?.length ? <p className="field__error" role="alert">{errors[0]}</p> : null;
}
