"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SubmitButton, useActionFormState } from "@/components/ui/Form";

export const STEPS = ["KİMLİK", "OKUL", "YETENEKLER", "ONAY"] as const;
const MAX = 10 * 1024 * 1024;
const SUMMARY = [["fullName", "Ad soyad"], ["email", "E-posta"], ["department", "Bölüm"], ["classYear", "Sınıf"], ["gpa", "AGNO"], ["category", "Kategori"], ["transcript", "Transkript"], ["githubUrl", "GitHub"]] as const;
const CATEGORY_TEXT: Record<string, string> = { programmer: "Programcı", designer: "Tasarımcı" };

/**
 * SCR-05 "karakter oluşturma": tek form, dört adım. JS yoksa tüm adımlar alt alta görünür.
 * İleri düğmesi yalnızca o adımın alanlarını tarayıcıda denetler; asıl doğrulama sunucuda.
 */
export function ApplicationWizard({ steps }: { steps: ReactNode[] }) {
  const state = useActionFormState();
  const root = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [js, setJs] = useState(false);
  const [summary, setSummary] = useState<[string, string][]>([]);
  useEffect(() => setJs(true), []);

  // Sunucu hata döndürünce hatalı ilk alanın adımını aç.
  useEffect(() => {
    if (!state.fields) return;
    const bad = root.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    const idx = Number(bad?.closest<HTMLElement>("[data-step]")?.dataset.step ?? 0);
    setStep(idx);
    requestAnimationFrame(() => bad?.focus());
  }, [state]);

  const section = (i: number) => root.current?.querySelector<HTMLElement>(`[data-step="${i}"]`);
  const go = (to: number) => {
    if (to > step) {
      const fields = section(step)?.querySelectorAll<HTMLInputElement>("input, select, textarea") ?? [];
      for (const el of fields) if (!el.checkValidity()) { el.reportValidity(); return; }
    }
    if (to === STEPS.length - 1) {
      const form = root.current?.closest("form");
      if (form) {
        const fd = new FormData(form);
        const out: [string, string][] = [];
        for (const [k, label] of SUMMARY) {
          const v = fd.get(k);
          const text = v instanceof File ? v.name : (v ?? "").toString();
          if (text) out.push([label, k === "classYear" ? `${text}. sınıf` : k === "category" ? CATEGORY_TEXT[text] ?? text : text]);
        }
        setSummary(out);
      }
    }
    setStep(to);
    requestAnimationFrame(() => section(to)?.querySelector<HTMLElement>("h2")?.focus());
  };

  return (
    <div ref={root} className={`wizard ${js ? "wizard--js" : ""}`}>
      <ProgressBar value={step + 1} max={STEPS.length} label={`Karakter oluştur · ${STEPS[step]}`} />
      <ol className="wizard__steps" aria-label="Adımlar">
        {STEPS.map((s, i) => <li key={s} className={i === step ? "is-current" : i < step ? "is-done" : ""} aria-current={i === step ? "step" : undefined}>{i + 1}. {s}</li>)}
      </ol>
      {state.error && state.fields?.transcript === undefined && <p className="field__help">Güvenlik nedeniyle seçtiğin dosya korunmaz; transkriptini yeniden seçmen gerekebilir.</p>}
      {steps.map((content, i) => (
        <section key={i} data-step={i} className={`wizard__step ${i === step ? "is-current" : ""}`} aria-labelledby={`adim-${i}`}>
          <h2 id={`adim-${i}`} tabIndex={-1} className="wizard__title">{i + 1}/4 · {STEPS[i]}</h2>
          {content}
          {i === STEPS.length - 1 && js && summary.length > 0 && (
            <dl className="wizard__summary">{summary.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          )}
          <div className="wizard__nav">
            {js && i > 0 && <button type="button" className="pixel-btn pixel-btn--secondary" onClick={() => go(i - 1)}>◀ Geri</button>}
            {js && i < STEPS.length - 1 && <button type="button" className="pixel-btn pixel-btn--primary" onClick={() => go(i + 1)}>İleri ▶</button>}
            {i === STEPS.length - 1 && <SubmitButton pendingText="Yükleniyor…">Başvuruyu gönder</SubmitButton>}
          </div>
        </section>
      ))}
    </div>
  );
}

/** Transkript seçici: ad + boyut gösterir, 10 MB üstünü tarayıcıda da uyarır. */
export function TranscriptInput({ required = true, help }: { required?: boolean; help?: string }) {
  const state = useActionFormState();
  const [info, setInfo] = useState("");
  const err = state.fields?.transcript;
  // Gönderimden sonra form sıfırlanır ve dosya seçimi silinir; eski dosya adını gösterme.
  useEffect(() => setInfo(""), [state]);
  return (
    <div className="field">
      <label htmlFor="transcript" className="field__label">Transkript (PDF, en fazla 10 MB)</label>
      <input id="transcript" name="transcript" type="file" accept="application/pdf,.pdf" required={required}
        aria-invalid={err ? true : undefined} aria-describedby={`transcript-help${err ? " transcript-err" : ""}`} className="field__input field__file"
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.setCustomValidity(f && f.size > MAX ? "Transkript en fazla 10 MB olabilir." : "");
          setInfo(f ? `${f.name} · ${(f.size / 1024 / 1024).toFixed(2)} MB` : "");
        }} />
      <p id="transcript-help" className="field__help">{info || help || "e-Devlet ya da öğrenci bilgi sisteminden indirdiğin PDF. Yalnızca organizasyon ekibi görür."}</p>
      {err && <p id="transcript-err" className="field__error">{err[0]}</p>}
    </div>
  );
}

