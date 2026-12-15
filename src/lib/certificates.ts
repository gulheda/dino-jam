/** Sertifika metinleri ve belge numarası (FR-16). Sunucu ve arayüz aynı metni kullanır. */

export type CertificateKind = "participation" | "award" | "instructor" | "jury";

export const CERTIFICATE_TITLE: Record<CertificateKind, string> = {
  participation: "Katılım Sertifikası",
  award: "Başarı Sertifikası",
  instructor: "Teşekkür Belgesi",
  jury: "Teşekkür Belgesi",
};

export const CERTIFICATE_KIND_LABEL: Record<CertificateKind, string> = {
  participation: "Katılım",
  award: "Ödül",
  instructor: "Eğitmen teşekkür",
  jury: "Jüri teşekkür",
};

/** Belgenin gövde cümlesi; ad soyaddan sonra gelir. */
export function certificateSentence(kind: CertificateKind, eventName: string, detail: string) {
  switch (kind) {
    case "participation": return `${eventName} eğitim kampına ve Game Jam'e katılarak sertifika koşullarını sağlamıştır.`;
    case "award": return `${eventName} Game Jam'inde takımıyla aşağıdaki ödülü kazanmıştır.`;
    case "instructor": return `${eventName} eğitim kampına ${(detail || "eğitmen").toLocaleLowerCase("tr")} olarak katkı sağlamıştır.`;
    case "jury": return `${eventName} Game Jam'inde jüri üyesi olarak görev almıştır.`;
  }
}

/** Şablon yer tutucuları (ödev 16): {etkinlik} etkinlik adı, {detay} ödül ya da görev. Başka süslü parantez kabul edilmez. */
export const TEMPLATE_PLACEHOLDERS = ["etkinlik", "detay"] as const;
export const CERTIFICATE_KINDS: CertificateKind[] = ["participation", "award", "instructor", "jury"];

/** Şablonda bilinmeyen yer tutucu varsa onu döndürür, yoksa null. */
export function unknownPlaceholder(tpl: string): string | null {
  for (const m of tpl.matchAll(/\{([^{}]*)\}/g)) if (!(TEMPLATE_PLACEHOLDERS as readonly string[]).includes(m[1]!)) return m[0];
  return /[{}]/.test(tpl.replace(/\{(etkinlik|detay)\}/g, "")) ? "{" : null;
}

export function renderTemplate(tpl: string, v: { eventName: string; detail: string }) {
  return tpl.replace(/\{etkinlik\}/g, v.eventName).replace(/\{detay\}/g, v.detail).replace(/\s+/g, " ").trim();
}

/** Karışan harfler (0/O, 1/I/L) yok: 32 karakter. */
export const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const CODE_RE = /^DJ\d{2}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;

/** Kullanıcının yazdığı numarayı kanonik biçime çevirir; geçersizse null. Boşluk, tire, küçük harf ve O/I/L karışıklığı tolere edilir. */
export function normalizeCode(raw: string): string | null {
  const s = raw.toUpperCase().replace(/[\s\-_.]/g, "");
  if (!/^DJ\d{2}[0-9A-Z]{8}$/.test(s)) return null;
  const body = s.slice(4).replace(/O/g, "0").replace(/[IL]/g, "1");
  const code = `${s.slice(0, 4)}-${body.slice(0, 4)}-${body.slice(4)}`;
  return CODE_RE.test(code) ? code : null;
}

export const verifyPath = (code: string) => `/sertifika/${encodeURIComponent(code)}`;

/** Adres parçasını güvenle çözer; bozuk yüzde kodlamasında ham metni döner. */
export function safeDecode(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
