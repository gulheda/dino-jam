import { CheckField, Field, SelectField, TextAreaField } from "@/components/ui/Form";
import { formatGpa, type FormFieldDef } from "@/server/services/application.schema";

type Faculty = { name: string; departments: string[] };

/** Düzenleme formunda başlangıç değerleri; yeni başvuruda boş. */
export type ApplicationValues = {
  faculty?: string; department?: string; classYear?: number; gpaCenti?: number | null; category?: string;
  githubUrl?: string | null; portfolioUrl?: string | null; experience?: string | null; technologies?: string | null;
  motivation?: string | null; phone?: string; fullName?: string; extra?: Record<string, string | boolean>;
};

function Dynamic({ f, value }: { f: FormFieldDef; value?: string | boolean }) {
  const name = `extra_${f.key}`;
  const common = { name, label: f.label, required: f.required, help: f.help ?? undefined };
  const v = value === undefined ? undefined : value === true ? "on" : value === false ? "" : value;
  if (f.type === "select") return <SelectField {...common} options={f.options} defaultValue={v} />;
  if (f.type === "textarea") return <TextAreaField {...common} maxLength={1000} defaultValue={v} />;
  if (f.type === "checkbox") return <CheckField {...common} defaultValue={v} />;
  return <Field {...common} type={f.type === "url" ? "url" : "text"} maxLength={300} defaultValue={v} />;
}

/** Ödev 03 "OKUL" adımı: fakülte/bölüm listesi ayardan, sınıf ve genel not ortalaması. Transkript ayrı verilir. */
export function SchoolFields({ faculties, v = {} }: { faculties: Faculty[]; v?: ApplicationValues }) {
  const departments = [...new Set(faculties.flatMap((f) => f.departments))].sort((a, b) => a.localeCompare(b, "tr"));
  return (
    <>
      {faculties.length > 0
        ? <SelectField name="faculty" label="Fakülte / yüksekokul" options={faculties.map((f) => f.name)} defaultValue={v.faculty} />
        : <Field name="faculty" label="Fakülte / yüksekokul" maxLength={120} defaultValue={v.faculty} />}
      <Field name="department" label="Bölüm" list="bolumler" maxLength={120} defaultValue={v.department} help="Yazmaya başla, listeden seç" />
      <datalist id="bolumler">{departments.map((d) => <option key={d} value={d} />)}</datalist>
      <SelectField name="classYear" label="Sınıf" options={[1, 2, 3, 4, 5, 6].map((n) => [String(n), `${n}. sınıf`])} defaultValue={v.classYear ? String(v.classYear) : undefined} />
      <Field name="gpa" label="Genel not ortalaması (AGNO)" inputMode="decimal" pattern="[0-4]([.,][0-9]{1,2})?" maxLength={4}
        defaultValue={v.gpaCenti == null ? undefined : formatGpa(v.gpaCenti)} help="4'lük sistemde, transkriptindeki gibi (ör. 3,25)" />
    </>
  );
}

/** Ödev 03 "YETENEKLER" adımı: zorunlu kategori, isteğe bağlı GitHub/portfolyo/deneyim/teknolojiler/motivasyon ve etkinliğe özel alanlar. */
export function SkillFields({ fields, v = {} }: { fields: FormFieldDef[]; v?: ApplicationValues }) {
  return (
    <>
      <SelectField name="category" label="Kategori" options={[["programmer", "Programcı"], ["designer", "Tasarımcı"]]} defaultValue={v.category}
        help="Takımlar bu dağılıma göre kurulur; kontenjan kategori başına ayrılabilir" />
      <Field name="githubUrl" label="GitHub profili" type="url" required={false} defaultValue={v.githubUrl ?? undefined} help="https://github.com/kullanici-adi" />
      <Field name="portfolioUrl" label="Portfolyo" type="url" required={false} maxLength={300} defaultValue={v.portfolioUrl ?? undefined} help="itch.io, ArtStation, Behance… https:// ile" />
      <TextAreaField name="experience" label="Önceki oyun geliştirme deneyimi" required={false} maxLength={1000} defaultValue={v.experience ?? undefined} help="Katıldığın jam'ler, yaptığın oyunlar" />
      <Field name="technologies" label="Bildiğin teknoloji ve araçlar" required={false} maxLength={300} defaultValue={v.technologies ?? undefined} help="Ör. Unity, C#, Godot, Aseprite, Blender" />
      <TextAreaField name="motivation" label="Katılım motivasyonun" required={false} maxLength={2000} defaultValue={v.motivation ?? undefined} help="Neden DINO JAM? Ne öğrenmek istiyorsun?" />
      {fields.map((f) => <Dynamic key={f.key} f={f} value={v.extra?.[f.key]} />)}
    </>
  );
}
