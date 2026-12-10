"use client";

import { useState } from "react";
import { useActionFormState } from "@/components/ui/Form";
import { renderMail } from "@/lib/mail-templates";

/** Konu + gövde editörü ve örnek veriyle canlı önizleme (FR-14.2). */
export function TemplateEditor({ templateKey, subject, body, fields, required, sample }: {
  templateKey: string; subject: string; body: string; fields: Record<string, string>; required: string[]; sample: Record<string, string>;
}) {
  const state = useActionFormState();
  const [s, setS] = useState(state.values?.subject ?? subject);
  const [b, setB] = useState(state.values?.body ?? body);
  const preview = renderMail(templateKey, sample, { subject: s, body: b }, "https://dinojam.example");
  const err = state.fields ?? {};
  return (
    <div className="tpl-editor">
      <div className="tpl-editor__edit">
        <div className="field">
          <label htmlFor="tpl-subject" className="field__label">Konu</label>
          <input id="tpl-subject" name="subject" className="field__input" value={s} maxLength={150} onChange={(e) => setS(e.target.value)} aria-invalid={err.subject ? true : undefined} aria-describedby={err.subject ? "tpl-subject-err" : undefined} />
          {err.subject && <p id="tpl-subject-err" className="field__error">{err.subject.join(" ")}</p>}
        </div>
        <div className="field">
          <label htmlFor="tpl-body" className="field__label">Gövde (düz metin)</label>
          <textarea id="tpl-body" name="body" className="field__input tpl-editor__body" rows={12} value={b} maxLength={4000} onChange={(e) => setB(e.target.value)} aria-invalid={err.body ? true : undefined} aria-describedby={`tpl-fields${err.body ? " tpl-body-err" : ""}`} />
          {err.body && <p id="tpl-body-err" className="field__error">{err.body.join(" ")}</p>}
        </div>
        <div id="tpl-fields" className="tpl-fields">
          <p className="field__label">Kullanılabilir alanlar</p>
          <ul>
            {Object.entries(fields).map(([k, l]) => (
              <li key={k}><code>{`{{${k}}}`}</code> {l}{required.includes(k) && <span className="badge badge--brick">ZORUNLU</span>}</li>
            ))}
          </ul>
          <p className="field__help">Koşullu bölüm: <code>{"{{#alan}}…{{/alan}}"}</code> yalnızca alan doluysa görünür.</p>
        </div>
      </div>
      <section className="tpl-preview" aria-label="Önizleme (örnek veri)">
        <p className="field__label">Önizleme · örnek veri</p>
        <p className="tpl-preview__subject">{preview.subject}</p>
        <pre className="tpl-preview__body">{preview.text}</pre>
      </section>
    </div>
  );
}
