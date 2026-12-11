# FEAT-15 · Sertifika ve doğrulama: teknik tasarım

## 1. Kapsam

- FR-16.1: koşulu sağlayanlara şablondan PDF sertifika otomatik tanımlanır; belge numarası ve QR ile herkese açık doğrulanır.
- FR-16.2: iptal edilen sertifika doğrulamada geçersiz görünür.
- AT-22: "İptal edilmiş belge doğrulamada geçersiz görünür" (`tests/acceptance/AT-22-revoked-certificate.test.ts`).
- Ekran: SCR-18. Üç yüzü var:
  - Vitrin: `/sertifika` (numara ile sorgu) ve `/sertifika/[kod]` (sonuç, QR'ın açtığı sayfa).
  - Oyuncu: `/sertifikalarim`.
  - Kontrol odası: `/yonetim/etkinlikler/[id]/sertifikalar` sekmesi.

## 2. Belge türleri ve koşullar

| Tür (`certificate_kind`) | Başlık | Koşul (otomatik) |
| --- | --- | --- |
| `participation` | Katılım Sertifikası | Etkinlikte katılımcı rolü. Devam oranı ≥ `certificates.minAttendancePercent`; hiç bitmiş oturum yoksa oran yok sayılır ve koşul sağlanmaz (eşik 0 değilse). `requireSubmission` açıksa takımın oyunu kesinleşmiş olmalı (`final_version_id` dolu, durum submitted/published). |
| `award` | Başarı Sertifikası | Sonuçlar açıklanmış (`results_reveal_at <= now`). Ödülü kazanan oyunun takımındaki her üye, her ödül için ayrı belge. Ayrıntı satırı: "<ödül adı> · <oyun adı>". |
| `instructor` | Teşekkür Belgesi | Etkinlikte bitmiş en az bir oturumun eğitmeni (`session_instructors` veya baş eğitmen). Ayrıntı: "Eğitmen" / "Yardımcı eğitmen" (rolüne göre). |
| `jury` | Teşekkür Belgesi | Etkinlikte jüri rolü ve en az bir gönderilmiş puan. Ayrıntı: "Jüri üyesi". |

Devam oranı FEAT-06'daki kuralla hesaplanır (`attendance.ts` içindeki `rateOf` dışa açılır: mazeret paydadan düşer, kayıtsız bitmiş oturum gelmedi sayılır).

## 3. Şablon

- Ayar `certificates` bölümü iki alan kazanır:
  - `signerName` (varsayılan "DINO JAM Organizasyon Kurulu")
  - `signerTitle` (varsayılan "Balıkesir Üniversitesi")
- Yapılandırma merkezi → Sertifika sekmesinde düzenlenir. Eski kayıtlarda alanlar yoksa varsayılan gelir (migrasyonsuz).
- Belgenin metni tanımlandığı anda dondurulur: ad soyad, etkinlik adı, başlık, ayrıntı, imzacı. Sonradan ad ya da ayar değişse de doğrulama sayfası ve PDF tanımlandığı günkü bilgiyi gösterir.
- PDF (`src/server/files/certificate-pdf.ts`) bağımlılık eklemeden elle yazılır:
  - A4 yatay, piksel çerçeve ve köşe blokları. Renkler `tokens.json`'dan okunur.
  - Helvetica / Helvetica-Bold standart yazı tipi, WinAnsi kodlaması. Türkçe harfler için `/Differences` ile şu glifler eklenir: Ğ ğ İ ı Ş ş.
  - QR, mevcut `qrcode` paketinin matrisinden dikdörtgenlerle çizilir. Doğrulama adresini taşır: `<origin>/sertifika/<kod>`.
  - Etkin içerik yok (betik, bağlantı eylemi, ek dosya). `validatePdf` ile denetlenir.

## 4. Veri (migrasyon 0015_certificates)

- `certificate_kind` enum: `participation`, `award`, `instructor`, `jury`.
- `certificates` tablosu:
  - `id`, `event_id` FK restrict, `user_id` FK restrict, `kind`, `award_id` FK set null
  - `scope text NOT NULL DEFAULT ''`: ödül belgesinde ödül kimliği, diğerlerinde boş.
  - `code text UNIQUE`: belge numarası.
  - Dondurulmuş metin: `holder_name`, `event_name`, `title`, `detail`, `signer_name`, `signer_title`.
  - `issued_at`, `issued_by` (NULL = otomatik), `revoked_at`, `revoked_by`, `revoke_reason`, `created_at`.
- Kısıtlar:
  - `certificates_active`: (event_id, user_id, kind, scope) üzerinde kısmi benzersiz indeks, `WHERE revoked_at IS NULL`. Aynı belgenin iki geçerli kopyası olamaz.
  - CHECK `certificates_revoke`: `revoked_at` ile `revoke_reason` birlikte dolu ya da birlikte boş.
- İndeks: `certificates_user` (user_id).
- `events.certificates_issued_at`: otomatik tanımlamanın çalıştığı an. Zamanlayıcı her etkinlik için bir kez çalışır.

Belge numarası `DJ27-7KQ4-M9XA` biçimindedir. Önek etkinlik yılının son iki hanesi, ardından 8 rastgele karakter gelir. Alfabe Crockford tabanlı 32 harftir; 0/O ve 1/I/L karışmaz. Bu da 32⁸ ≈ 1,1 × 10¹² olasılık eder ve numara tahminle bulunamaz. Sorguda boşluk, tire ve küçük harf normalize edilir; O→0, I/L→1 dönüşümü yapılır.

## 5. Servis sözleşmeleri (`src/server/services/certificates.ts`)

| Fonksiyon | Yetki (`can`) | Çıktı / hata |
| --- | --- | --- |
| `listCertificatesAdmin(db, actor, eventId, now)` | `event.manage` | belgeler + tanımlanmayı bekleyen uygun kişi sayısı + özet; 403 |
| `issueEligible(db, actor, eventId, now)` | `event.manage` | `{ issued }`. Daha önce hiç belgesi olmayan (geçerli ya da iptal) uygun kişilere tanımlar. İptal edilmiş belge kendiliğinden geri gelmez. |
| `issueCertificate(db, actor, eventId, raw: issueInput, now)` | `event.manage` | `{ id, code }`. Elle tanımlama ya da iptalden sonra yeniden düzenleme. Tür participation/instructor/jury olabilir; kişinin etkinlikte ilgili rolü olmalı (422). Geçerli kopya varsa 409. |
| `revokeCertificate(db, actor, id, raw: revokeInput, now)` | `event.manage` (belgenin etkinliği) | Gerekçe 5–300 karakter (422). Zaten iptalse 409. Yoksa 404. |
| `myCertificates(db, actor)` | oturum (yalnız kendi belgeleri) | iptal edilenler dahil, iptal bilgisi ile |
| `verifyCertificate(db, rawCode)` | herkese açık (`can` yok, bilinçli) | `{ status: "valid" \| "revoked" \| "not_found", certificate? }`. Yalnızca dondurulmuş metin, tarih ve durum döner. İptal gerekçesi, kullanıcı kimliği ve e-posta dönmez. |
| `certificatePdf(db, rawCode, origin)` | herkese açık; numara taşıyıcı anahtardır | PDF baytları. İptal edilmişse `ConflictError` (route 410 döner), yoksa 404. |
| `autoIssueCertificates(db, now)` | sistem (zamanlayıcı) | Sonuçları açıklanmış, yayında ve `certificates_issued_at` boş etkinlikler için `issueEligible` mantığını bir kez çalıştırır. |

Şemalar `certificates.schema.ts` içinde: `issueInput { userId: uuid, kind }`, `revokeInput { reason }`, `codeInput` (normalize).

## 6. Route ve server action

| Yol | Tür | Durum kodları |
| --- | --- | --- |
| `/sertifika` | sayfa, form GET → `/sertifika/[kod]` | — |
| `/sertifika/[kod]` | sayfa (herkese açık) | Bulunamazsa sayfa "bulunamadı" durumunu gösterir (200, `noindex`) |
| `/sertifika/[kod]/pdf` | route handler | 200 PDF, 404 yok, 410 iptal |
| `/sertifikalarim` | sayfa (oturum) | — |
| `/yonetim/etkinlikler/[id]/sertifikalar` | sayfa | 404 yetkisiz |
| `issueEligibleAction`, `issueCertificateAction`, `revokeCertificateAction` | server action | form durumları |

## 7. Eş zamanlılık

- Tanımlama: `INSERT … ON CONFLICT DO NOTHING`. Kısmi benzersiz indeks, iki eş zamanlı "Koşulu sağlayanlara tanımla" çağrısında aynı belgenin iki kez yazılmasını engeller.
- İptal: `UPDATE … SET revoked_at … WHERE id = ? AND revoked_at IS NULL RETURNING`. İki eş zamanlı iptalden yalnızca biri yazar, diğeri 409 alır.
- Otomatik tanımlama: `UPDATE events SET certificates_issued_at = now WHERE id = ? AND certificates_issued_at IS NULL RETURNING`. Etkinliği tek çalıştırıcı alır.

## 8. Dış servis

Yok. PDF ve QR süreç içinde üretilir. E-posta bildirimi bu FEAT'te yok; belge oyuncu panelinde görünür.

## 9. Denetim

- `certificate.issued` {kind, code}: elle tanımlama.
- `certificate.auto_issued` {count}: toplu tanımlama.
- `certificate.revoked` {code}.

İptal gerekçesi denetim kaydına yazılmaz; kişisel bilgi içerebilir. Gerekçe yalnızca belge satırında durur ve yalnızca organizatör görür.
