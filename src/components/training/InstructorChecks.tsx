"use client";

import { useActionFormState } from "@/components/ui/Form";

const ROLE: Record<string, string> = { instructor: "Eğitmen", assistant_instructor: "Yardımcı eğitmen" };

/** Eğitmen seçimi. Form gönderildikten sonra React alanları sıfırlar; seçim sunucunun döndürdüğü değerden geri yüklenir. */
export function InstructorChecks({ instructors, initial = [] }: { instructors: { userId: string; fullName: string; role: string }[]; initial?: string[] }) {
  const state = useActionFormState();
  const back = state.values?.instructorIds;
  const selected = back !== undefined ? back.split(",").filter(Boolean) : initial;
  const err = state.fields?.instructorIds;
  return (
    <fieldset className="checks" aria-describedby={err ? "instructors-err" : undefined}>
      <legend className="field__label">Eğitmenler <span className="field__opt">(isteğe bağlı, en çok 6; ilk işaretlenen baş eğitmen)</span></legend>
      {instructors.length === 0 ? <p className="field__help">Bu etkinlikte eğitmen rolü olan kimse yok. Kullanıcılar ekranından rol ver.</p>
        : instructors.map((i) => (
          // Değer değişince kutunun yeniden kurulması için anahtar seçime bağlı.
          <label key={`${i.userId}:${selected.includes(i.userId)}`} className="checks__opt">
            <input type="checkbox" name="instructorIds" value={i.userId} defaultChecked={selected.includes(i.userId)} />
            {i.fullName} <span className="field__help">· {ROLE[i.role] ?? i.role}</span>
          </label>
        ))}
      {err && <p id="instructors-err" className="field__error">{err[0]}</p>}
    </fieldset>
  );
}
