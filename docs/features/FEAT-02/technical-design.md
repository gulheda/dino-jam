# FEAT-02 · Başvuru formu, Lobi durumu, transkript — teknik tasarım

Tarih: 2026-12-09 · Skill: detailed-design

## 1. Kapsam

FR-03.1–03.6, FR-01.2 (dosya sahipliği), NFR-SEC.5, NFR-SEC.6, KVKK (açık rıza). AT-01 (var), AT-06, AT-19.
Kapsam dışı: dinamik alanları düzenleyen organizatör ekranı (FEAT-03 yapılandırma merkezi); başvuru listesi/inceleme ekranı (FEAT-04); kabul ve katılım onayı (FEAT-05). S3 adaptörü FEAT-22.

## 2. Veri

- `event_form_fields(id, event_id FK cascade, key, label, type enum[text, textarea, select, checkbox, url], required, options jsonb string[], help, position)`; `UNIQUE(event_id, key)`. `key` `^[a-z][a-z0-9_]{1,39}$`.
- `files(id, event_id FK, purpose enum[transcript], storage_key UNIQUE (rastgele, kullanıcı girdisi içermez), content_type, size_bytes, sha256, created_at)`.
- `applications` ek alanlar: `extra jsonb` (dinamik alan yanıtları), `transcript_file_id FK files`, `kvkk_consent_at timestamptz NOT NULL`, `tracking_token_hash text UNIQUE` (Lobi bağlantısı; ham değer yalnızca e-postada).
- Migrasyon `0002_applications.sql`.

## 3. Servis sözleşmeleri

| Fonksiyon | Girdi | Çıktı / hata | Yetki |
| --- | --- | --- | --- |
| `getApplicationForm(db, slug, now)` | etkinlik slug | `{event, fields, open}` / 404 | herkese açık |
| `submitApplication(db, raw, {transcript, store, now})` | `applicationInput` + dinamik alan şeması + PDF | `{id, status, trackingToken}` / 422, 409, 404 | herkese açık (pencere açıkken) |
| `getApplicationStatus(db, token)` | Lobi belirteci | `{event, fullName, status, createdAt, stages}` ya da `null` | belirteci bilen |
| `getTranscript(db, store, actor, fileId)` | dosya id | `{bytes, size}` / 404, 403 | `can(actor, "application.read", {eventId, ownerId: application.userId})` |
| `validatePdf(name, bytes)` | dosya | `void` / 422 | — |

`validatePdf` (AT-19): uzantı `.pdf`; boyut 1 B–10 MB; ilk baytlar `%PDF-1.` / `%PDF-2.`; son 1 KB içinde `%%EOF`; isimlerdeki `#xx` kaçışları çözüldükten sonra etkin içerik anahtarları reddedilir: `/JavaScript`, `/JS`, `/Launch`, `/EmbeddedFile`, `/RichMedia`, `/XFA`, `/AA`, `/OpenAction` + JS. İstemcinin gönderdiği MIME türüne güvenilmez.

Dinamik alanlar: `buildExtraSchema(fields)` her alan için Zod şeması üretir (zorunlu/isteğe bağlı, `select` için yalnızca tanımlı seçenekler, `url` https, metin ≤ 1000). Tanımsız anahtarlar atılır.

## 4. Route ve action

- `GET /basvuru` → yayındaki etkinliğin formu (SCR-05); pencere kapalıysa boş durum.
- Server action `submitApplicationAction` (multipart). `experimental.serverActions.bodySizeLimit = "11mb"`; boyut servis katmanında ayrıca kontrol edilir.
- `GET /lobi/basvuru?k=` → durum (SCR-06), `Referrer-Policy: no-referrer`, `robots: noindex`.
- `GET /api/dosyalar/[id]` → transkript indirme. 401 oturum yok, 404 yok, 403 yetkisiz (AT-06). Yanıt: `Content-Type: application/pdf`, `Content-Disposition: attachment`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox`.

## 5. Eş zamanlılık ve tutarlılık

Sıra: doğrula → PDF'i rastgele anahtarla depoya yaz → tek transaction'da `files` + `applications` + `email_outbox` → transaction düşerse depodaki dosya silinir. Mükerrer başvuru `UNIQUE(event_id, student_no)` ile (AT-01).

## 6. Dış servisler

Depolama `BlobStore` arayüzü: `put/get/delete`. Yerel: `.data/files` (`FILES_DIR`), testler bellek içi. Dosya adı kullanıcıdan gelmez (yol geçişi yok). Üretimde S3 özel kova + imzalı süreli bağlantı (ADR-0005). E-posta outbox'a yazılır; gönderim FEAT-05.

## 7. Denetim ve kişisel veri

`file.transcript_downloaded` (actor, file id) denetim kaydı. Öğrenci no, telefon ve transkript içeriği loglanmaz. Lobi sayfası telefon, öğrenci no, e-posta göstermez.
