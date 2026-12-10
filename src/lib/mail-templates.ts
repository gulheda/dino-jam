/**
 * E-posta şablon kataloğu (FR-14.2). Varsayılanlar burada; etkinlik bazlı özelleştirme `email_templates` tablosunda.
 * Sözdizimi: `{{alan}}` değer; `{{#alan}}…{{/alan}}` yalnızca alan doluysa görünen bölüm. Gövde düz metindir.
 */
export interface MailTemplateDef {
  label: string;
  help: string;
  fields: Record<string, string>;
  /** Gövdeden silinemeyen yer tutucular (bağlantısız e-posta işe yaramaz). */
  required: string[];
  subject: string;
  body: string;
  /** Etkinliğe bağlı değilse organizatör düzenleyemez. */
  eventScoped: boolean;
  sample: Record<string, string>;
}

const EV = { event: "Etkinlik adı" };
const NAME = { name: "Alıcının adı" };

export const MAIL_TEMPLATES: Record<string, MailTemplateDef> = {
  application_received: {
    label: "Başvuru alındı", help: "Başvuru formu gönderilince.", eventScoped: true,
    fields: { ...NAME, ...EV, link: "Lobi durum bağlantısı" }, required: ["link"],
    subject: "{{event}} başvurun alındı",
    body: "Merhaba {{name}},\n\n{{event}} başvurun bize ulaştı. Durumunu buradan takip edebilirsin:\n{{link}}\n\nDINO JAM ekibi",
    sample: { name: "Deniz Örnek", event: "DINO JAM 2027", link: "/lobi/basvuru?k=ornek" },
  },
  application_accepted: {
    label: "Kabul", help: "Aday kabul edilince; katılım onayı ister.", eventScoped: true,
    fields: { ...NAME, ...EV, deadline: "Onay son tarihi", activation: "Hesap etkinleştirme bağlantısı (yeni hesaplarda)" }, required: ["activation"],
    subject: "{{event}}: kabul edildin!",
    body: "Merhaba {{name}},\n\n{{event}} kampına kabul edildin. Katılımını {{deadline}} tarihine kadar Lobi'den onaylaman gerekiyor.\n{{#activation}}\nHesabını etkinleştir: {{activation}}\n{{/activation}}\nDINO JAM ekibi",
    sample: { name: "Deniz Örnek", event: "DINO JAM 2027", deadline: "12 Şubat 2027 18:00", activation: "/aktivasyon?t=ornek" },
  },
  waitlist_invited: {
    label: "Yedekten davet", help: "Boşalan yere yedek listeden davet.", eventScoped: true,
    fields: { ...NAME, ...EV, deadline: "Onay son tarihi", activation: "Hesap etkinleştirme bağlantısı (yeni hesaplarda)" }, required: ["activation"],
    subject: "{{event}}: yer açıldı, seni bekliyoruz",
    body: "Merhaba {{name}},\n\nYedek listedeydin; {{event}} kampında senin için yer açıldı. {{deadline}} tarihine kadar onaylaman gerekiyor.\n{{#activation}}\nHesabını etkinleştir: {{activation}}\n{{/activation}}\nDINO JAM ekibi",
    sample: { name: "Deniz Örnek", event: "DINO JAM 2027", deadline: "12 Şubat 2027 18:00", activation: "/aktivasyon?t=ornek" },
  },
  application_rejected: {
    label: "Ret", help: "Başvuru reddedilince.", eventScoped: true,
    fields: { ...NAME, ...EV }, required: [],
    subject: "{{event}} başvurun hakkında",
    body: "Merhaba {{name}},\n\nBu yıl {{event}} için seni seçemedik. Gelecek yıl başvurursan önceliklendirileceksin.\n\nDINO JAM ekibi",
    sample: { name: "Deniz Örnek", event: "DINO JAM 2027" },
  },
  session_changed: {
    label: "Eğitim değişikliği", help: "Oturumun saati, yeri, başlığı ya da eğitmeni değişince.", eventScoped: true,
    fields: { ...EV, title: "Oturum adı", when: "Yeni zaman", location: "Yer", link: "Oturum bağlantısı" }, required: ["link"],
    subject: "{{event}}: \"{{title}}\" oturumu güncellendi",
    body: "\"{{title}}\" oturumunda değişiklik var.\n\nZaman: {{when}}\n{{#location}}Yer: {{location}}\n{{/location}}\nAyrıntılar: {{link}}",
    sample: { event: "DINO JAM 2027", title: "Godot ile 2D", when: "12 Şubat 2027 14:00", location: "Lab 3", link: "/egitim/ornek" },
  },
  session_cancelled: {
    label: "Eğitim iptali", help: "Oturum iptal edilince.", eventScoped: true,
    fields: { ...EV, title: "Oturum adı", when: "Planlanan zaman", reason: "İptal gerekçesi" }, required: [],
    subject: "{{event}}: \"{{title}}\" iptal edildi",
    body: "{{when}} tarihindeki \"{{title}}\" oturumu iptal edildi.\n\nGerekçe: {{reason}}",
    sample: { event: "DINO JAM 2027", title: "Godot ile 2D", when: "12 Şubat 2027 14:00", reason: "Eğitmen hastalandı." },
  },
  announcement: {
    label: "Duyuru", help: "E-postası açık duyuru yayınlanınca.", eventScoped: true,
    fields: { ...EV, title: "Duyuru başlığı", body: "Duyuru metni", link: "Bildirimler bağlantısı" }, required: ["body"],
    subject: "{{event}}: {{title}}",
    body: "{{title}}\n\n{{body}}\n\nTüm duyurular: {{link}}",
    sample: { event: "DINO JAM 2027", title: "Jam finali Teknokent'te", body: "48 saat, tek tema.", link: "/bildirimler" },
  },
  reminder_confirm: {
    label: "Hatırlatma: katılım onayı", help: "Kabul edilmiş ama onay vermemiş adaya, son tarihten önce.", eventScoped: true,
    fields: { ...NAME, ...EV, deadline: "Onay son tarihi", link: "Lobi bağlantısı" }, required: ["link"],
    subject: "Hatırlatma: {{event}} katılımını onayla",
    body: "Merhaba {{name}},\n\n{{event}} katılım onayın için son tarih {{deadline}}. Onaylamazsan yerin yedek listeye geçer.\n{{link}}",
    sample: { name: "Deniz Örnek", event: "DINO JAM 2027", deadline: "12 Şubat 2027 18:00", link: "/lobi" },
  },
  reminder_inputs: {
    label: "Hatırlatma: yaratıcı girdiler", help: "Girdisi eksik katılımcıya, sandık kilitlenmeden önce.", eventScoped: true,
    fields: { ...NAME, ...EV, deadline: "Girdi son tarihi", link: "Girdiler bağlantısı" }, required: ["link"],
    subject: "Hatırlatma: {{event}} girdilerin eksik",
    body: "Merhaba {{name}},\n\nYaratıcı girdilerin henüz tamam değil. Sandık {{deadline}} tarihinde kilitleniyor.\n{{link}}",
    sample: { name: "Deniz Örnek", event: "DINO JAM 2027", deadline: "13 Şubat 2027 09:00", link: "/girdiler" },
  },
  reminder_submission: {
    label: "Hatırlatma: oyun teslimi", help: "Oyunu kesinleşmemiş takım üyelerine, jam bitmeden önce.", eventScoped: true,
    fields: { ...NAME, ...EV, team: "Takım adı", deadline: "Teslim son tarihi", link: "Oyun kaydı bağlantısı" }, required: ["link"],
    subject: "Hatırlatma: {{team}} oyununu kesinleştir",
    body: "Merhaba {{name}},\n\n{{team}} takımının oyunu henüz kesinleşmedi. Teslim {{deadline}} tarihinde kapanıyor.\n{{link}}",
    sample: { name: "Deniz Örnek", event: "DINO JAM 2027", team: "Yankı Ekibi", deadline: "16 Şubat 2027 09:00", link: "/takim/oyun" },
  },
  password_reset: {
    label: "Şifre sıfırlama", help: "Sistem e-postası; etkinliğe bağlı değil.", eventScoped: false,
    fields: { ...NAME, link: "Sıfırlama bağlantısı" }, required: ["link"],
    subject: "DINO JAM şifre sıfırlama",
    body: "Merhaba {{name}},\n\nŞifreni sıfırlamak için bağlantı (1 saat geçerli):\n{{link}}\n\nBu isteği sen yapmadıysan bu e-postayı yok say.",
    sample: { name: "Deniz Örnek", link: "/sifre-sifirla?t=ornek" },
  },
};

export const EVENT_TEMPLATE_KEYS = Object.keys(MAIL_TEMPLATES).filter((k) => MAIL_TEMPLATES[k]!.eventScoped);
const LINK_KEYS = new Set(["link", "activation"]);
const TOKEN = /\{\{\s*([#/]?)([a-z_]+)\s*\}\}/g;

/** Şablonda geçen yer tutucular (bölüm işaretleri dahil). */
export function placeholdersOf(text: string) {
  return [...text.matchAll(TOKEN)].map((m) => ({ kind: m[1] as "" | "#" | "/", name: m[2]! }));
}

/** Kaydetmeden önce denetim: bilinmeyen alan, kapanmamış bölüm, silinmiş zorunlu alan. Alan → hata listesi. */
export function checkTemplate(key: string, subject: string, body: string): Record<string, string[]> {
  const def = MAIL_TEMPLATES[key];
  if (!def) return { key: ["Bilinmeyen şablon."] };
  const errs: Record<string, string[]> = {};
  for (const [field, text] of [["subject", subject], ["body", body]] as const) {
    const ps = placeholdersOf(text);
    const unknown = [...new Set(ps.filter((p) => !(p.name in def.fields)).map((p) => p.name))];
    if (unknown.length) (errs[field] ??= []).push(`Bilinmeyen alan: ${unknown.map((u) => `{{${u}}}`).join(", ")}`);
    const open: string[] = [];
    for (const p of ps) {
      if (p.kind === "#") open.push(p.name);
      else if (p.kind === "/" && open.pop() !== p.name) { (errs[field] ??= []).push(`{{/${p.name}}} eşleşmiyor.`); break; }
    }
    if (open.length) (errs[field] ??= []).push(`{{#${open[0]}}} bölümü kapanmamış.`);
  }
  const used = new Set(placeholdersOf(body).filter((p) => p.kind === "").map((p) => p.name));
  const missing = def.required.filter((r) => !used.has(r));
  if (missing.length) (errs.body ??= []).push(`Gövdede kalmalı: ${missing.map((m) => `{{${m}}}`).join(", ")}`);
  if (/[\r\n]/.test(subject)) (errs.subject ??= []).push("Konu tek satır olmalı.");
  return errs;
}

function fill(text: string, payload: Record<string, string>, origin: string) {
  const val = (k: string) => {
    const v = payload[k] ?? "";
    return LINK_KEYS.has(k) && v.startsWith("/") ? origin.replace(/\/$/, "") + v : v;
  };
  // Bölümler: içte olandan dışa doğru, en çok 5 tur (iç içe kullanım için).
  let out = text;
  for (let i = 0; i < 5; i++) {
    const next = out.replace(/\{\{#([a-z_]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, k: string, inner: string) => (payload[k] ? inner : ""));
    if (next === out) break;
    out = next;
  }
  return out.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, k: string) => val(k));
}

/** Konu ve düz metin gövde. Bağlantılar mutlak adrese çevrilir. */
export function renderMail(key: string, payload: Record<string, string>, override?: { subject: string; body: string } | null, origin = process.env.APP_ORIGIN ?? "http://localhost:3000") {
  const def = MAIL_TEMPLATES[key];
  const subject = override?.subject ?? def?.subject ?? key;
  const body = override?.body ?? def?.body ?? Object.entries(payload).map(([k, v]) => `${k}: ${v}`).join("\n");
  return { subject: fill(subject, payload, origin).replace(/\s+/g, " ").trim(), text: fill(body, payload, origin).replace(/\n{3,}/g, "\n\n").trim() };
}
