# Test Raporu

## 2026-12-09 · FEAT-02 kabul doğrulaması

Komut: `npm run typecheck && npx vitest run`. Sonuç: 12 dosya, 58 test, tümü geçti. Production build geçti.

| AT | Test dosyası | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| AT-01 | `tests/acceptance/AT-01-duplicate-application.test.ts` | Transkriptli akışa güncellendi; eş zamanlı mükerrer gönderimde reddedilenin dosyası depodan silinir. | geçti |
| AT-06 | `tests/acceptance/AT-06-transcript-access.test.ts` | Etkinliğin organizatörü, admin ve başvuru sahibi indirir (denetim kaydı yazılır); başka etkinliğin organizatörü, aynı etkinlikteki katılımcı/jüri/eğitmen 403; olmayan dosya 404. HTTP: oturumsuz 401, yetkisiz 403, yetkili 200 `application/pdf` + `attachment` + `no-store` + `CSP: sandbox`; içerik birebir aynı. | geçti |
| AT-19 | `tests/acceptance/AT-19-file-validation.test.ts` | .pdf uzantılı EXE, .exe uzantılı PDF, HTML, boş, kesik, 10 MB üstü, `/JavaScript`, `#xx` kaçışlı JavaScript, `/Launch`, gömülü dosya, sıkıştırılmış akışa gizlenmiş JavaScript ve sıkıştırma bombası reddedilir; zararlı dosyalı başvuruda depoya, `files` ve `applications` tablolarına hiçbir şey yazılmaz. | geçti |

Birim: `application-form.test.ts` (dinamik alanlar: zorunlu, seçenek dışı değer, `javascript:` bağlantısı, tanımsız anahtarların atılması; KVKK rızası; başvuru dönemi dışı 409; Lobi belirteci yalnızca özet olarak saklanır, durum telefon/öğrenci no döndürmez).

Tarayıcıda uçtan uca (headless Chrome, production build, ayrı PGlite ve dosya klasörü): boş adımda ileri gidilmez; 4 adım + PDF yükleme + özet; gönderimde Lobi "Karakterin oluşturuldu"; sahte belirteçte boş durum; mükerrer başvuruda uyarı ve alanlar korunur; zararlı PDF'te 2. adım açılır, odak dosya alanında, sınıf seçimi korunur; 390 px'te form ve Lobi taşmaz. Depoda yalnızca kabul edilen başvurunun dosyası var (izin 0600).

Açık not: PDF taraması bilinen etkin içerik anahtarlarını ve Flate akışlarını kapsar; üretimde ek olarak antivirüs taraması (ClamAV vb.) FEAT-22 kapsamında değerlendirilecek.

## 2026-12-09 · FEAT-01 kabul doğrulaması

Komut: `npm run typecheck && npx vitest run`. Sonuç: 9 dosya, 32 test, tümü geçti. Production build geçti.

| AT | Test dosyası | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| AT-05 | `tests/acceptance/AT-05-one-time-token.test.ts` | Tüketim tek koşullu `UPDATE … WHERE used_at IS NULL AND expires_at > now() RETURNING`; ikinci kullanım 410 ve şifre değişmez; eş zamanlı iki kullanımdan tam biri başarılı; süresi dolmuş ve yanlış amaçlı belirteç reddedilir; geçersiz şifre belirteci harcamaz. DB'de yalnızca SHA-256 özeti var. | geçti |
| AT-07 | `tests/acceptance/AT-07-event-scoped-access.test.ts` | 2027 organizatörü 2026 başvurularında 403; katılımcı 403; admin okur. Atanmamış role geçiş 403. Pasifleştirilen kullanıcının oturumları silinir ve giriş yapamaz. | geçti |

Birim: `password.test.ts` (Argon2id, politika), `auth-login.test.ts` (genel hata mesajı, 5 hatada 15 dk kilit ve kilidin açılması, 7 günlük oturum, çıkış), `seed-demo.test.ts`.

Tarayıcıda uçtan uca (headless Chrome, production build, ayrı PGlite klasörü): yanlış şifre genel uyarı; aktivasyon formu, zayıf şifre alan hatası, başarıda /panel; aynı bağlantı ikinci kez "geçersiz" boş durumu; çıkış sonrası /panel → /giris; jüri 2027 → 2026 rol değişimi; jüri için /yonetim/kullanicilar 404; admin `next` yönlendirmesi; pasifleştirme ve pasif kullanıcının girişinin reddi; production'da /dev/posta 404; mobil 390 px taşma yok.

Açık not: PGlite tek bağlantılı olduğundan eş zamanlılık testleri yerelde sıralı çalışır; CI Postgres'te tekrar edilecek.


## 2026-12-08 · FEAT-00 kabul doğrulaması

Ortam: Node 24, Vitest 4, bellek içi PGlite (PostgreSQL 17 WASM). Komut: `npx vitest run`. Sonuç: 4 dosya, 16 test, tümü geçti.

| AT | Test dosyası | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| AT-01 | `tests/acceptance/AT-01-duplicate-application.test.ts` | Gerçek DB kısıtı `UNIQUE(event_id, student_no)`; farklı e-posta/adla ikinci başvuru 409, tabloda tek satır. Eş zamanlı iki gönderim `Promise.allSettled` ile; PGlite tek bağlantılı olduğu için yerelde sıralı çalışır, CI'da Postgres ile tekrar edilecek. | geçti |
| AT-15 | `tests/acceptance/AT-15-criteria-weights.test.ts` | Toplam ≠ 100, kesirli, negatif ve boş liste reddedilir. İş kuralı birim seviyesinde; jüri kriteri kaydetme servisi (FEAT-11) bu fonksiyonu çağırmalı. | geçti |
| AT-20 | `tests/acceptance/AT-20-theme-isolation.test.ts` | Yeni sürüm yalnızca kendi etkinliğine bağlanır; arşiv etkinliğinin `current_theme_id`'si ve tema satırı birebir aynı; v1 satırı değişmedi; başka etkinliğin organizatörü 403. | geçti |

Kısmi kapsam: AT-07 ve AT-18 için `can()` birim testleri var (`tests/unit/can.test.ts`); entegrasyon testleri FEAT-01 ve FEAT-07'de yazılacak.

Elle kontrol (görsel, test kapsamı dışı): SCR-01 masaüstü 1440×900 ve mobil 390×844 ekran görüntüleriyle kontrol edildi; yatay taşma yok (`scrollWidth = 390`).
