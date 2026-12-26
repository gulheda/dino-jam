# Canlıya alma kılavuzu

FEAT-22 kapsamında yazıldı. Bu belge NFR-OPS.1, NFR-OPS.2, NFR-SEC.5 ve NFR-PERF.1 için uygulamanın hazır olduğunu ve nasıl kurulacağını anlatır. Barındırma seçimi ve canlı adres, "initial-deployment" aşamasında yapılır.

## 1. Gereksinimler

- Node.js 20 ya da üstü (CI'da 22).
- PostgreSQL 16. Yerelde ve testte PGlite yeterlidir.
- HTTPS sonlandıran bir ters vekil ya da platform.
- Oyunlar için ayrı bir alan adı, örneğin `play.` alt alanı (FR-12.3, AT-23).

## 2. Ortam değişkenleri

| Değişken | Zorunlu | Açıklama |
| --- | --- | --- |
| `DATABASE_URL` | canlıda evet | PostgreSQL bağlantısı. Boşsa PGlite kullanılır (`PGLITE_DATA_DIR`). |
| `APP_ORIGIN` | canlıda evet | Örn. `https://dinojam.example`. QR ve sertifika adresleri bununla üretilir. `https://` ile başlarsa HSTS ve `upgrade-insecure-requests` açılır. |
| `PLAY_ORIGIN` | canlıda evet | Örn. `https://play.dinojam.example`. Oyun dosyaları yalnızca bu alan adından sunulur. CSP `frame-src` buna izin verir. |
| `FILE_STORE` | hayır | `db` ise dosyalar Postgres'te (`blobs`) tutulur; kalıcı diski olmayan barındırma için (bölüm 9). |
| `FILES_DIR` | evet | Transkript, materyal, oyun ve medya dosyaları. Web'den doğrudan sunulmaz; kalıcı diskte olmalı. |
| `JOB_TICKER` / `JOB_TICKER_MS` | hayır | Dakikalık iş saati (e-posta kuyruğu, hatırlatmalar). Tek örnekte açık bırakılır. |
| `ALLOW_DEMO` | hayır | `1` ise `npm run db:demo` üretimde de çalışır (yalnızca tanıtım kurulumu). |

`.env` dosyası depoda değildir (`.gitignore`). Örnek: `.env.example`.

## 3. Kurulum

```bash
npm ci
npm run build                # tokens + next build
DATABASE_URL=... APP_ORIGIN=... PLAY_ORIGIN=... FILES_DIR=/srv/dinojam/files npm start
```

- Migrasyonlar uygulama açılırken otomatik uygulanır (`drizzle/`).
- Örnek etkinlikler ve form alanları:
  - PGlite ilk açılışta kendiliğinden eklenir;
  - Postgres'te `npm run db:demo -- --yes` ile eklenir.
- Sağlık denetimi: `GET /api/health` → `{"ok":true,"db":"ok"}`. Veritabanı yoksa 503 döner.

## 4. Demo hesaplar (NFR-OPS.2)

`npm run db:demo -- --yes` şunları ekler:
- 3 örnek etkinlik: 2027 başvurusu açık (Teknokent kamp + GameJam programı), 2026 eğitim kampı aşamasında (13 katılımcı, 8 oturum, yoklama, hakediş; eğitim 1 Ara 2026 – 14 Şub 2027), 2025 tamamlanmış ve arşivde;
- her rol için bir demo hesap;
- arşivde Hall of Fame;
- medya duvarı;
- sponsor ve bütçe verisi.

Her adım yalnızca bir kez eklenir.

| Rol | E-posta |
| --- | --- |
| Admin | `admin@demo.dinojam.test` |
| Organizatör | `organizator@demo.dinojam.test` |
| Eğitmen | `egitmen@demo.dinojam.test` |
| Jüri | `juri@demo.dinojam.test` |
| Katılımcı | `katilimci@demo.dinojam.test` |

Parola: `Dino2027demo`.

Bu parola belgelerde açık olduğu için demo verisi gerçek öğrenci verisi tutan bir kuruluma eklenmez. Üretimde komut `ALLOW_DEMO=1` olmadan çalışmaz.

## 5. Yedek ve geri yükleme (NFR-OPS.2)

```bash
npm run backup -- /yedekler        # <zaman>/db.tar.gz ya da db.dump + files.tar.gz (izin 600)
npm run restore -- /yedekler/<zaman>   # yalnızca PGlite; hedef klasörler boş olmalı
```

- Postgres'te yedek `pg_dump --format=custom` ile alınır. Geri yükleme `pg_restore --clean --no-owner --dbname "$DATABASE_URL" db.dump` ile yapılır.
- PGlite tek süreçlidir: yedeği sunucu kapalıyken al.
- Önerilen sıklık: günlük yedek, 14 gün saklama ve ayda bir geri yükleme provası.
- Yedekler kişisel veri (transkript) içerir: şifreli diskte ve erişimi kısıtlı tutulur.

## 6. Güvenlik (NFR-SEC.5)

Uygulama sayfaları:
- her istekte yeni nonce'lu CSP alır (`src/proxy.ts`, `src/lib/csp.ts`);
- betikler yalnızca nonce ile çalışır, `object-src 'none'`, `frame-ancestors 'none'`, `form-action 'self'`;
- `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (yalnızca kamera, QR için), `Cross-Origin-Opener-Policy` başlıkları gelir;
- HTTPS'te HSTS açılır;
- `X-Powered-By` kapalıdır.

Dosya ve oyun uçları kendi başlıklarını verir:
- dosya uçları: `sandbox` CSP ve `nosniff`;
- oyunlar: `sandbox allow-scripts` ve `frame-ancestors APP_ORIGIN`.

Diğer önlemler:
- Server action'lar Next'in origin denetimiyle CSRF'e karşı korunur.
- Oturum çerezi `HttpOnly`, `SameSite=Lax` ve üretimde `Secure`.
- `npm audit --omit=dev`: 0 açık.
  - Kalan 4 orta düzey bulgu yalnızca geliştirme aracı `drizzle-kit`'in eski esbuild bağımlılığında. Canlı pakete girmez ve yalnızca migrasyon üretirken yerelde çalışır.

## 7. Performans (NFR-PERF.1)

- `tests/perf/NFR-PERF-1-concurrent-applications.test.ts`: 100 eş zamanlı başvuru, hata oranı < %1. CI'da her push'ta koşar.
- `npm run load-test -- <adres> 100`: okuma uçlarına eş zamanlı istek atar; gecikme yüzdeliklerini ve hata oranını yazar. Sonuçlar `docs/test-report.md`'de.

## 8. Bilinen sınırlılıklar

- **Canlı ortam:** Render ücretsiz planına göre hazırlandı (bölüm 9). Ayrı oyun alan adı ve zamanlanmış yedek ücretsiz planda yok.
- **Testlerin veritabanı:** testler bellek içi PGlite'ta koşuyor. Kontenjan kilidi (AT-02) ve eş zamanlı halk oyu (AT-24) gerçek Postgres'te yeniden koşulmalı.
- **E-posta:** geliştirmede e-postalar konsola yazılır. Üretimde SMTP sağlayıcısı ile SPF/DKIM gerekir.
- **GitHub puanlaması:** GitHub API'sinin anonim hız sınırına bağlıdır. Belirteç verilmezse yenileme işleri kuyrukta bekler.
- **Dosya deposu:** dosyalar yerel diskte tutulur. Birden çok sunucuya ölçeklenmek için nesne deposu adaptörü gerekir (ADR-0005).
- **Saklama silmesi:** arka plan zamanlayıcısıyla çalışır (`JOB_TICKER`). Zamanlayıcı kapalıysa süresi dolan veri silinmez.
- **Yedekler:** kişisel veri içerir. Şifreli diskte ve erişimi kısıtlı tutulmalıdır.
- **Tasarım:** çapa ekranların superdesign varyant oturumu yapılmadı; ekranlar doğrudan kodda tasarlandı.
- **Hata sayfaları:** kök `loading.tsx` akış başlattığı için bulunamayan sayfalar 404 içeriğiyle ama HTTP 200 koduyla döner. Erişim engeli etkilenmez: içerik gösterilmez.

## 9. Render'a kurulum (ücretsiz plan)

Depodaki `render.yaml` bir Render Blueprint'tir. Şunları kurar:
- **`dinojam-db`:** ücretsiz PostgreSQL 16, Frankfurt.
- **`dino-jam`:** ücretsiz Node web servisi, Frankfurt.
  - `main` dalına her push'ta yeniden yayımlanır.
  - Sağlık denetimi: `/api/health`.

**Adımlar**
1. https://dashboard.render.com adresinde GitHub hesabıyla giriş yapın.
2. **New → Blueprint** seçin ve `gulheda/dino-jam` deposunu seçin.
3. **Apply** deyin. İlk derleme birkaç dakika sürer.
4. Adres `https://dino-jam.onrender.com` biçimindedir. Ad doluysa Render sona bir ek koyar.
   - `APP_ORIGIN` boş bırakılabilir: uygulama Render'ın verdiği `RENDER_EXTERNAL_URL` adresini kullanır (QR, sertifika bağlantısı, HSTS).
   - Kendi alan adınızı bağlarsanız `APP_ORIGIN` değerini o adrese ayarlayın.

**Açılışta ne olur**
- `npm run db:demo -- --yes` çalışır (`ALLOW_DEMO=1`): migrasyonları uygular, demo hesapları ve 3 örnek etkinliği ekler. Var olanı atlar.
- Ardından `npm start` çalışır.
- Demo hesapları ve parolası bölüm 4'te.

**Ücretsiz planın farkları**
- **Dosyalar:** ücretsiz web servisinin diski kalıcı değildir. `FILE_STORE=db` ile transkript, medya, oyun ve materyal dosyaları Postgres'teki `blobs` tablosunda tutulur (migrasyon 0023, `dbStore`). Ücretli planda kalıcı disk eklenirse bu ayar kaldırılıp `FILES_DIR` diske yöneltilebilir.
- **Uyku:** servis 15 dakika boşta kalınca uyur; sonraki ilk istek yaklaşık 1 dakika sürer. Uyurken arka plan işleri (hatırlatma, saklama silmesi) çalışmaz.
- **Veritabanı süresi:** ücretsiz Postgres 30 gün sonra sona erer ve 1 GB ile sınırlıdır. Kalıcı kullanım için ücretli plana geçilmeli; geçmeden önce `npm run backup` ile yedek alınmalı.
- **Oyun origin'i:** ayrı oyun alan adı (`PLAY_ORIGIN`) yoktur. Oyunlar aynı alan adından, `sandbox allow-scripts` CSP'siyle (`allow-same-origin` olmadan) opak bir origin'de çalışır; ana sitenin çerezlerine ve depolamasına erişemez. Tam ayrım için ikinci bir alan adı bağlanıp `PLAY_ORIGIN` ayarlanmalı.
- **E-posta:** SMTP adaptörü yok. E-postalar kuyrukta bekler, gönderilmez. Demo hesaplar etkin geldiği için giriş için e-posta gerekmez.
