"use client";

import { useActionFormState } from "@/components/ui/Form";

/** Hedef roller. Form gönderilince React alanları sıfırlar; seçim sunucunun döndürdüğü değerden geri yüklenir. */
export function AudienceChecks({ options, initial = [] }: { options: [string, string][]; initial?: string[] }) {
  const state = useActionFormState();
  const back = state.values?.audience;
  const selected = back !== undefined ? back.split(",").filter(Boolean) : initial;
  return (
    <fieldset className="checks checks--row">
      <legend className="field__label">Hedef roller <span className="field__opt">(hiçbiri seçilmezse etkinlikteki herkes)</span></legend>
      {options.map(([v, l]) => (
        <label key={`${v}:${selected.includes(v)}`} className="checks__opt">
          <input type="checkbox" name="audience" value={v} defaultChecked={selected.includes(v)} /> {l}
        </label>
      ))}
    </fieldset>
  );
}
