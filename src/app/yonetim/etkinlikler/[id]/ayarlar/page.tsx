import type { Metadata } from "next";
import Link from "next/link";
import { replaceFormFieldsAction, updateSettingsAction } from "@/app/actions/events";
import { JuryCriteriaEditor } from "@/components/admin/JuryTotal";
import { ListEditor } from "@/components/admin/ListEditor";
import { ActionForm, CheckField, Field, SelectField, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { CERTIFICATE_KIND_LABEL, CERTIFICATE_KINDS, CERTIFICATE_TITLE, certificateSentence } from "@/lib/certificates";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { getEventForEdit, listFormFields } from "@/server/services/event-admin";
import { getEventSettings } from "@/server/services/event-settings";

export const metadata: Metadata = { title: "Yapılandırma merkezi" };
export const dynamic = "force-dynamic";

const TABS = [
  ["secim", "Seçim", "FEAT-04 ve FEAT-05 aday sıralaması ve kabulde kullanır."],
  ["degerlendirme", "Değerlendirme", "SCR-22 aday puanlama kriterleri; her kriter 0–10 puanlanır, ağırlıklar toplamı 100 olmalı."],
  ["yoklama", "Yoklama", "FEAT-06 yoklama ve FEAT-15 sertifika koşulunda kullanır."],
  ["takim", "Takım", "FEAT-08 takım oluşturmada kullanır."],
  ["girdiler", "Girdiler", "Katılımcının yazacağı girdi sayıları ve takım sandığı. Son tarih Girdiler sekmesinde."],
  ["ucret", "Ücret", "FEAT-07 hakediş hesabında kullanır."],
  ["juri", "Jüri", "FEAT-11 puanlamada kullanır; ağırlıklar toplamı 100 olmalı (AT-15)."],
  ["hatirlatma", "Hatırlatmalar", "Son tarihten kaç saat önce hatırlatma e-postası gideceği; 0 kapalı. Metinler Duyurular → E-posta şablonlarında."],
  ["sertifika", "Sertifika", "FEAT-15 belge koşulu ve imza bloğu. Değişiklik yalnızca bundan sonra tanımlanan belgelere yansır; düzenlenmiş belgenin metni dondurulur."],
  ["form", "Başvuru formu", "SCR-05 başvuru formunun etkinliğe özel alanları."],
  ["gorunurluk", "Vitrin görünürlüğü", "Açılış sayfasında hangi bölümlerin görüneceği. Kapalı bölümün verisi ziyaretçiye hiç gönderilmez. Sonucu Etkinlik → Durum'daki ön izlemeyle gör."],
  ["depolama", "Depolama", "Kişi başı medya ve takım başı oyun kotası; transkript ve reddedilen medyanın saklama süresi. Süresi dolan veri zamanlayıcıyla silinir."],
  ["okul", "Fakülte ve bölüm", "Başvuru formundaki fakülte/bölüm listesi. Her satır bir fakülte: \"Fakülte: Bölüm, Bölüm\". Bölüm yazmazsan aday bölümünü serbest yazar; liste boşsa fakülte de serbesttir."],
] as const;

export default async function SettingsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sekme?: string }> }) {
  const { id } = await params;
  const { sekme } = await searchParams;
  const tab = TABS.find(([k]) => k === sekme) ?? TABS[0];
  const s = await requireUser(`/yonetim/etkinlikler/${id}/ayarlar`);
  const db = await getDb();
  const { readOnly } = await orNotFound(getEventForEdit(db, s.actor, id));
  const st = await getEventSettings(db, id);
  const hid = (section: string) => ({ eventId: id, section });
  const save = !readOnly && <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>;
  const num = (name: string, label: string, v: number, min: number, max: number, help?: string) =>
    <Field name={name} label={label} type="number" min={min} max={max} defaultValue={String(v)} help={help} />;

  return (
    <div className="settings">
      <nav className="subtabs" aria-label="Ayar bölümleri">
        {TABS.map(([k, l]) => <Link key={k} href={`?sekme=${k}`} className="subtabs__tab" aria-current={k === tab[0] ? "page" : undefined}>{l}</Link>)}
      </nav>
      <HudCard title={`SCR-29 · ${tab[1]}`}>
        <p className="field__help">{tab[2]}</p>
        {tab[0] === "secim" && (
          <ActionForm action={updateSettingsAction} hidden={hid("selection")} disabled={readOnly}>
            <fieldset className="field check-group">
              <legend className="field__label">Öncelikli sınıflar</legend>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <label key={n} className="check"><input type="checkbox" name="priorityClassYears" value={n} defaultChecked={st.selection.priorityClassYears.includes(n)} /> {n}. sınıf</label>
              ))}
            </fieldset>
            <div className="form--row form">
              {num("classYearBonus", "Öncelikli sınıf bonusu", st.selection.classYearBonus, 0, 100, "Puan")}
              {num("previousRejectBonus", "Önceki ret bonusu", st.selection.previousRejectBonus, 0, 100, "Puan")}
              {num("waitlistSize", "Yedek liste", st.selection.waitlistSize, 0, 200, "Kişi")}
              {num("confirmationDays", "Katılım onay süresi", st.selection.confirmationDays, 1, 30, "Gün")}
              {num("gpaBonus", "AGNO katkısı", st.selection.gpaBonus, 0, 100, "4,00 ortalamanın getirdiği puan; diğerleri orantılı. 0 kapalı")}
              {num("githubBonus", "GitHub katkısı", st.selection.githubBonus, 0, 100, "300+ yıllık katkı ve 10+ repo bu puanı alır; azı orantılı. 0 kapalı")}
            </div>
            {save}
          </ActionForm>
        )}
        {tab[0] === "gorunurluk" && (
          <ActionForm action={updateSettingsAction} hidden={hid("visibility")} disabled={readOnly}>
            <fieldset className="field check-group">
              <legend className="field__label">Açılış sayfasında göster</legend>
              {([["showQuota", "Kontenjan"], ["showRules", "Kurallar"], ["showTeam", "Ekip (organizatör ve eğitmenler)"], ["showSponsors", "Sponsorlar"], ["showFaq", "Sık sorulan sorular"]] as const).map(([k, l]) => (
                <label key={k} className="check"><input type="checkbox" name={k} defaultChecked={st.visibility[k]} /> {l}</label>
              ))}
            </fieldset>
            {save}
          </ActionForm>
        )}
        {tab[0] === "okul" && (
          <ActionForm action={updateSettingsAction} hidden={hid("faculties")} disabled={readOnly}>
            <TextAreaField name="text" label="Fakülte ve bölümler" required={false} maxLength={8000} defaultValue={st.faculties.text} help="Her satır: Fakülte adı: Bölüm 1, Bölüm 2" />
            {save}
          </ActionForm>
        )}
        {tab[0] === "degerlendirme" && (
          <ActionForm action={updateSettingsAction} hidden={hid("review")} disabled={readOnly}>
            <JuryCriteriaEditor initial={st.review.criteria} disabled={readOnly} />
            {save}
          </ActionForm>
        )}
        {tab[0] === "yoklama" && (
          <ActionForm action={updateSettingsAction} hidden={hid("attendance")} disabled={readOnly} className="form form--row">
            {num("thresholdPercent", "Devam eşiği", st.attendance.thresholdPercent, 0, 100, "%")}
            {num("qrTtlSeconds", "QR kod süresi", st.attendance.qrTtlSeconds, 10, 600, "Saniye; kısa süre paylaşılan kodu geçersiz kılar")}
            {save}
          </ActionForm>
        )}
        {tab[0] === "takim" && (
          <ActionForm action={updateSettingsAction} hidden={hid("teams")} disabled={readOnly} className="form form--row">
            {num("minSize", "En az kişi", st.teams.minSize, 1, 10)}
            {num("maxSize", "En çok kişi", st.teams.maxSize, 1, 10)}
            {num("minDesigners", "Takım başına en az tasarımcı", st.teams.minDesigners, 0, 5)}
            {save}
          </ActionForm>
        )}
        {tab[0] === "girdiler" && (
          <ActionForm action={updateSettingsAction} hidden={hid("creativeInputs")} disabled={readOnly} className="form form--row">
            {num("concepts", "Kişi başı kavram", st.creativeInputs.concepts, 0, 5)}
            {num("colors", "Kişi başı renk", st.creativeInputs.colors, 0, 5)}
            {num("sentences", "Kişi başı cümle", st.creativeInputs.sentences, 0, 3)}
            {num("perTeam", "Takım sandığına girdi", st.creativeInputs.perTeam, 0, 20, "Jam başında her takıma dağıtılır")}
            {save}
          </ActionForm>
        )}
        {tab[0] === "depolama" && (
          <ActionForm action={updateSettingsAction} hidden={hid("storage")} disabled={readOnly} className="form form--row">
            {num("mediaQuotaMb", "Kişi başı medya kotası", st.storage.mediaQuotaMb, 10, 5000, "MB")}
            {num("gameQuotaMb", "Takım başı oyun kotası", st.storage.gameQuotaMb, 10, 5000, "MB, sürümler ve görseller")}
            {num("transcriptRetentionDays", "Transkript saklama", st.storage.transcriptRetentionDays, 30, 1825, "Gün, jam bitiminden sonra")}
            {num("mediaRetentionDays", "Reddedilen medya saklama", st.storage.mediaRetentionDays, 1, 365, "Gün, karardan sonra")}
            {save}
          </ActionForm>
        )}
        {tab[0] === "hatirlatma" && (
          <ActionForm action={updateSettingsAction} hidden={hid("reminders")} disabled={readOnly} className="form form--row">
            {num("confirmHours", "Katılım onayı", st.reminders.confirmHours, 0, 168, "Saat önce")}
            {num("inputsHours", "Yaratıcı girdiler", st.reminders.inputsHours, 0, 168, "Saat önce")}
            {num("submissionHours", "Oyun teslimi", st.reminders.submissionHours, 0, 168, "Saat önce")}
            {save}
          </ActionForm>
        )}
        {tab[0] === "ucret" && (
          <ActionForm action={updateSettingsAction} hidden={hid("payouts")} disabled={readOnly} className="form form--row">
            {num("instructorHourly", "Eğitmen saat ücreti", st.payouts.instructorHourly, 0, 100000, "TL")}
            {num("assistantHourly", "Yardımcı eğitmen saat ücreti", st.payouts.assistantHourly, 0, 100000, "TL")}
            {save}
          </ActionForm>
        )}
        {tab[0] === "juri" && (
          <ActionForm action={updateSettingsAction} hidden={hid("jury")} disabled={readOnly}>
            <JuryCriteriaEditor initial={st.jury.criteria} disabled={readOnly} />
            <SelectField name="tieBreak" label="Eşitlik kuralı" defaultValue={st.jury.tieBreak} options={[["criteria", "Kriter sırasına göre ayır (ilk kriter önce)"], ["shared", "Sırayı paylaştır"]]} help="Ağırlıklı toplamı eşit oyunlar için." />
            {save}
          </ActionForm>
        )}
        {tab[0] === "sertifika" && (
          <ActionForm action={updateSettingsAction} hidden={hid("certificates")} disabled={readOnly}>
            {num("minAttendancePercent", "Asgari devam", st.certificates.minAttendancePercent, 0, 100, "%")}
            <CheckField name="requireSubmission" label="Oyun teslimi şart" required={false} defaultValue={st.certificates.requireSubmission ? "on" : ""} />
            <div className="form--row form">
              <Field name="signerName" label="İmzacı" maxLength={80} defaultValue={st.certificates.signerName} help="Belgede imza çizgisinin altında." />
              <Field name="signerTitle" label="Unvan / kurum" maxLength={80} defaultValue={st.certificates.signerTitle} />
            </div>
            <h3 className="section-title section-title--sm">Belge şablonları</h3>
            <p className="field__help">Her belge türü için başlık ve gövde metni. Boş bırakılırsa varsayılan metin kullanılır. Yer tutucular: <code>{"{etkinlik}"}</code> etkinlik adı, <code>{"{detay}"}</code> ödül ya da görev. Ad soyad metnin üstünde yazar.</p>
            {CERTIFICATE_KINDS.map((k) => (
              <fieldset key={k} className="cert-template">
                <legend>{CERTIFICATE_KIND_LABEL[k]} <a href={`/yonetim/etkinlikler/${id}/sertifika-onizleme?tur=${k}`} target="_blank" rel="noopener">Ön izle ↗</a></legend>
                <Field name={`${k}Title`} label="Başlık" required={false} maxLength={60} defaultValue={st.certificates[`${k}Title`]} help={`Varsayılan: ${CERTIFICATE_TITLE[k]}`} />
                <TextAreaField name={`${k}Text`} label="Gövde metni" required={false} maxLength={400} defaultValue={st.certificates[`${k}Text`]}
                  help={`Varsayılan: ${certificateSentence(k, "{etkinlik}", "{detay}")}`} />
              </fieldset>
            ))}
            <p className="field__help">Ön izleme kayıtlı ayarları kullanır; değişikliği görmek için önce kaydet.</p>
            {save}
          </ActionForm>
        )}
        {tab[0] === "form" && (
          <ActionForm action={replaceFormFieldsAction} hidden={{ eventId: id }} disabled={readOnly}>
            <p className="field__help">Standart alanlar (ad, öğrenci no, e-posta, telefon, okul, transkript, motivasyon, KVKK) her zaman vardır. Buradaki alanlar 3. adımda görünür. Kaldırılan alanın eski yanıtları başvurularda saklanır.</p>
            <ListEditor addLabel="Alan ekle" disabled={readOnly} max={20} columns={[
              { key: "key", label: "Anahtar", type: "text", width: "140px", placeholder: "discord" },
              { key: "label", label: "Etiket", type: "text", width: "260px" },
              { key: "type", label: "Tür", type: "select", width: "130px", options: [["text", "Kısa metin"], ["textarea", "Uzun metin"], ["select", "Liste"], ["checkbox", "Onay kutusu"], ["url", "Bağlantı"]] },
              { key: "required", label: "Zorunlu", type: "checkbox", width: "80px" },
              { key: "options", label: "Seçenekler (virgülle)", type: "tags", width: "240px" },
              { key: "help", label: "Yardım metni", type: "text", width: "240px" },
            ]} initial={(await listFormFields(db, s.actor, id)).map((f) => ({ key: f.key, label: f.label, type: f.type, required: f.required, options: f.options.join(", "), help: f.help ?? "" }))} />
            {save}
          </ActionForm>
        )}
      </HudCard>
    </div>
  );
}
