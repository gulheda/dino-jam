import { CERTIFICATE_KIND_LABEL, certificateSentence, verifyPath } from "@/lib/certificates";
import type { VerifyResult } from "@/server/services/certificates";
import { Dino } from "@/components/ui/Dino";
import { DiplomaDino } from "./DiplomaDino";

const longDate = (d: Date) => d.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Istanbul" });

/**
 * SCR-18a doğrulama sonucu. Hook yok: sunucuda ve testte (AT-22) aynı çıktı.
 * İptal edilmiş belge her zaman GEÇERSİZ yazar ve PDF bağlantısı vermez (FR-16.2).
 */
export function VerifyCard({ result, origin, qrSvg }: { result: VerifyResult; origin: string; qrSvg?: string }) {
  if (result.status === "not_found") {
    return (
      <section className="cert-result cert-result--missing" role="status" aria-label="Doğrulama sonucu: bulunamadı">
        <Dino pose="scratch" size={112} label="Başını kaşıyan Dino" />
        <h2 className="cert-result__title">Belge bulunamadı</h2>
        <p>{result.code ? <>Bu numarayla (<span className="font-mono">{result.code}</span>) kayıtlı bir belge yok.</> : "Bu bir DINO JAM belge numarasına benzemiyor."} Numarayı kontrol edip tekrar dene.</p>
      </section>
    );
  }
  const c = result.certificate;
  const valid = result.status === "valid";
  const url = `${origin}${verifyPath(c.code)}`;
  return (
    <section className={`cert-result chamfer ${valid ? "cert-result--valid" : "cert-result--revoked"}`} role="status" aria-label={`Doğrulama sonucu: ${valid ? "geçerli" : "geçersiz"}`}>
      <header className="cert-result__head">
        {valid
          ? <span className="badge badge--neon cert-result__badge">GEÇERLİ</span>
          : <span className="badge badge--maroon cert-result__badge">GEÇERSİZ · İPTAL EDİLDİ</span>}
        <span className="font-mono cert-result__code">{c.code}</span>
      </header>
      <div className="cert-result__grid">
        <div className="cert-result__text">
          <p className="eyebrow">{c.title} · {CERTIFICATE_KIND_LABEL[c.kind]}</p>
          <h2 className="cert-result__name">{c.holderName}</h2>
          <p>{certificateSentence(c.kind, c.eventName, c.detail)}</p>
          {c.kind === "award" && c.detail && <p className="cert-result__detail">{c.detail}</p>}
          <dl className="kv">
            <div><dt>Etkinlik</dt><dd>{c.eventName}</dd></div>
            <div><dt>Tanımlandı</dt><dd>{longDate(c.issuedAt)}</dd></div>
            <div><dt>İmza</dt><dd>{c.signerName}, {c.signerTitle}</dd></div>
            {!valid && c.revokedAt && <div><dt>İptal</dt><dd>{longDate(c.revokedAt)}</dd></div>}
          </dl>
          {valid ? (
            <a className="pixel-btn pixel-btn--primary" href={`${verifyPath(c.code)}/pdf`} download>PDF indir</a>
          ) : (
            <p className="cert-result__warn">Bu belge düzenleyen tarafından iptal edildi; geçerli bir sertifika olarak kabul edilmez.</p>
          )}
        </div>
        {valid && (
          <div className="cert-result__side">
            {qrSvg && <div className="cert-result__qr" role="img" aria-label={`Doğrulama adresinin QR kodu: ${url}`} dangerouslySetInnerHTML={{ __html: qrSvg }} />}
            <DiplomaDino size={112} pose="jump" />
          </div>
        )}
      </div>
    </section>
  );
}
