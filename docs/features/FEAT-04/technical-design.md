# FEAT-04 · Aday değerlendirme — teknik tasarım

Tarih: 2026-12-09 · Skill: detailed-design

## 1. Kapsam
FR-04.1–04.5, AT-03, AT-21. Kabul/ret ve kontenjan kilidi FEAT-05'te; bu FEAT sıralar, puanlar ve listeyi dışa aktarır.

## 2. Veri (migrasyon `0004_review.sql`)
- `application_reviews(id, application_id FK cascade, reviewer_id FK users, scores jsonb {kriter: 0–10}, note, created_at, updated_at)`, `UNIQUE(application_id, reviewer_id)`.
- `jobs(id, type, payload jsonb, status enum[pending, done, failed], attempts, run_at, last_error, created_at, updated_at)`; indeks `(status, run_at)`.
- `github_snapshots(application_id PK FK cascade, login, public_repos, contributions_last_year, active_days_last_year, account_created_at, top_languages jsonb, fetched_at)`.
- Ayar bölümü `review: { criteria: [{name, weight}] }` toplam 100; varsayılan Motivasyon 40, Deneyim ve portfolyo 30, Akademik durum 30.

## 3. Puan
- Değerlendirici puanı = Σ (kriter puanı / 10 × ağırlık) → 0–100.
- Aday puanı = değerlendirici puanlarının ortalaması (değerlendirme yoksa `null`).
- Toplam = aday puanı + öncelik bonusları (`selection.classYearBonus` sınıf öncelikliyse, `selection.previousRejectBonus` önceki ret varsa).
- Önceki ret (AT-03): yılı daha küçük bir etkinlikte aynı (boşluksuz) öğrenci numarasıyla `rejected` durumlu başvuru.
- Sıralama eşitliğinde erken başvuru önde.

## 4. Servis sözleşmeleri
| Fonksiyon | Yetki | Not |
| --- | --- | --- |
| `listCandidates(actor, eventId, filtre)` | `application.read` | fakülte, sınıf, durum, öncelik; sıralama toplam/puan/tarih |
| `getCandidate(actor, appId)` | `application.read` | başvuru + dinamik yanıtlar + GitHub + kendi puanı + değerlendirme sayısı |
| `saveReview(actor, appId, {scores, note})` | `application.review` | kriterler ayarlardan; ilk değerlendirmede durum `submitted → under_review`; upsert |
| `buildShortlist(actor, eventId)` | `application.read` | değerlendirilmiş, `submitted/under_review` adaylar; ilk `quota` asil, sonraki `waitlistSize` yedek |
| `shortlistCsv(actor, eventId)` | `application.read` | UTF-8 BOM, `;` ayraç, CRLF; `= + - @ \t \r` ile başlayan hücre `'` ile etkisizleşir; denetim `application.exported` |
| `enqueueJob`, `runPendingJobs({github, now, limit})` | sistem | başarısızlıkta deneme sayısına göre 1, 5, 15, 60 dk sonra yeniden; 5 denemede `failed` |

GitHub adaptörü: `GithubClient.fetchProfile(login)`; gerçek istemci `api.github.com/users/{login}` + `/repos?per_page=100`, 5 sn zaman aşımı, isteğe bağlı `GITHUB_TOKEN`. Kullanıcı adı yalnızca `^[A-Za-z0-9-]{1,39}$`.

## 5. İş çalıştırma
Başvuru transaction'ında `github.fetch` işi kuyruğa girer. Next `after()` yanıt gönderildikten sonra kuyruğu bir kez işletir; SCR-22'de "GitHub verilerini yenile"; üretimde `npm run jobs` (cron). İş hatası isteği hiçbir zaman düşürmez (AT-21).

## 6. Route
- `/yonetim/etkinlikler/[id]/adaylar` (SCR-22 liderlik tablosu, filtre GET formu, asil/yedek önizleme)
- `/yonetim/etkinlikler/[id]/adaylar/[appId]` (aday kartı + değerlendirme formu)
- `GET /api/etkinlikler/[id]/aday-listesi` (CSV indirme; 401/404/403)
Yetkisiz kullanıcıya sayfalar 404.

## 7. Kişisel veri
Liste sayfası öğrenci no ve telefonu göstermez; aday kartı ve CSV yetkiliye gösterir. Dışa aktarma denetime yazılır.
