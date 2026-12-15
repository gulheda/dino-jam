# DINO JAM: Tehdit modeli ve güvenlik raporu

Yöntem: STRIDE. Kapsam: web uygulaması, veritabanı, dosya deposu, oyun oynatıcı, e-posta kuyruğu ve arka plan işleri. Güncelleme: 2026-12-15.

## Korunan varlıklar

- Kişisel veri: öğrenci no, telefon, e-posta, AGNO, transkript.
- Kimlik bilgileri: parola özetleri ve oturumlar.
- Ücret ve hakediş bilgisi.
- Jüri puanları ve sonuçlar.
- Gizli jam teması.
- Yüklenen oyunlar ve medya.

## Güven sınırları

1. Tarayıcı ↔ uygulama (HTTPS).
2. Uygulama ↔ veritabanı.
3. Uygulama ↔ dosya deposu.
4. Ana uygulama ↔ oyun origin'i (`PLAY_ORIGIN`). Kullanıcının yüklediği HTML/JS yalnızca burada çalışır.
5. Uygulama ↔ GitHub API ve e-posta sağlayıcısı.

## STRIDE

| Tehdit | Örnek senaryo | Önlem | Kanıt |
| --- | --- | --- | --- |
| **S**poofing | Parola deneme, oturum çalma | Argon2id; aynı e-postaya 15 dakikada 5 hatalı denemeden sonra 15 dakika kilit; oturum çerezi HttpOnly, SameSite=Lax, üretimde Secure; tek kullanımlık, 1 saat geçerli sıfırlama belirteci, veritabanında yalnızca SHA-256 özeti | AT-05, `tests/unit/auth-login.test.ts` |
| **T**ampering | Başkasının oyununu, puanını değiştirme; son tarihten sonra yükleme; form manipülasyonu | Her serviste `can()` + sahiplik; zod doğrulama; parametreli sorgular (Drizzle); son tarih sunucu saatiyle; puan gönderildikten sonra kilitli; tema satırları değişmez | AT-07, AT-13, AT-14, AT-20 |
| **R**epudiation | Ücret süresini değiştirip inkâr etme, kararları inkâr etme | `audit_logs`: kabul/ret kararı, süre düzeltmesi, takım taşıma, moderasyon, görünürlük, ekip görevleri, saklama silmesi; gerekçe zorunlu | AT-17 |
| **I**nformation disclosure | Transkript, ücret ya da tema sızması; IDOR; arşivde kişisel veri | Etkinlik bazlı rol; yetkisiz kaynakta 404; transkript özel depoda; tema SQL düzeyinde açıklama anına kadar gönderilmez; arşivde ve herkese açık sayfalarda ad kısaltılır; kişisel veri loglanmaz; `no-store` | AT-06, AT-07, AT-11, `tests/unit/archive.test.ts` |
| **D**enial of service | Büyük dosya, aynı anda yüzlerce başvuru, depolama doldurma | Dosya başına boyut sınırı (foto 10 MB, video 50 MB); kişi ve takım başına kota (FR-21.1); giriş hız sınırı; kontenjan kilidi; 100 eş zamanlı başvuru ölçüldü | NFR-PERF.1, AT-02, `tests/unit/operations.test.ts` |
| **E**levation of privilege | Yüklenen oyunun ana uygulamada script çalıştırması; XSS | Oyunlar ayrı origin'de, `sandbox allow-scripts` ile ve `allow-same-origin` olmadan; nonce'lu CSP; React kaçışı; dosya türü imzadan okunur, meta veri silinir; `X-Frame-Options: DENY`; rol atamasını yalnızca admin yapar | AT-19, AT-23, `tests/unit/csp.test.ts` |

## Güvenlik başlıkları

- Nonce'lu CSP (`src/proxy.ts`).
- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`.
- `Permissions-Policy`: kamera yalnızca QR yoklama için.
- HSTS: `APP_ORIGIN` https ise etkin.

## KVKK ve veri saklama

- Başvuruda açık rıza zamanı kaydedilir.
- Transkriptler jam bitişinden 365 gün sonra (ayarlanabilir), reddedilen ve gizlenen medya 30 gün sonra zamanlayıcıyla silinir.
- Silme işleminin denetim kaydında yalnızca sayılar tutulur.
- Politika herkese açık `/veri-politikasi` sayfasında yayımlanır (FR-21.3).

## Tedarik zinciri

CI'da `npm audit` çalışır:
- üretim bağımlılıkları için orta ve üstü düzeyde;
- tüm bağımlılıklar için yüksek düzeyde.

Gizli bilgiler `.env` dosyasında tutulur ve git'e girmez.

## Kalan riskler

- Canlı ortam henüz kurulmadı. HTTPS, ayrı oyun alan adı ve yedekleme takvimi canlıya alma aşamasında doğrulanacak.
- AT-02 ve AT-24 PGlite üzerinde geçti; Postgres'te yeniden çalıştırılacak.
- E-posta sağlayıcısı geliştirmede konsola yazar. Üretimde SPF/DKIM ayarı gerekir.
- Yük testi yerel makinede yapıldı. Canlı sunucuda tekrarlanmalı.
- Bağımsız sızma testi yapılmadı.
