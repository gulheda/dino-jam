# DINO JAM — Yazılım Gereksinimleri Belirtimi (SRS)

Sürüm 0.1 · 8 Aralık 2026 · Kaynak: `dino-jam-tasarim-dokumani.md` ve ödev metnindeki 27 madde.

## 1. Kapsam ve roller

DINO JAM; BAÜN oyun geliştirme kampını ve Game Jam etkinliğini başvurudan arşive kadar yönetir. Herkese açık vitrin ve rol bazlı paneller içerir.

| Rol | Kimlik | Panel |
| --- | --- | --- |
| Ziyaretçi | (oturumsuz) | Vitrin |
| Başvuru sahibi | `applicant` | Lobi |
| Katılımcı | `participant` | Oyuncu paneli |
| Eğitmen / yardımcı eğitmen | `instructor`, `assistant_instructor` | Usta paneli |
| Jüri | `jury` | Jüri masası |
| Organizatör | `organizer` | Kontrol odası |
| Sistem yöneticisi | `admin` | Ana bilgisayar |

Roller **etkinlik bazlıdır**: bir rol ataması (kullanıcı, etkinlik, rol) üçlüsüdür. Yalnızca `admin` global atanabilir. Bir kişi birden çok role sahip olabilir.

## 2. Fonksiyonel gereksinimler

Öncelik modülden gelir (P1 çekirdek, P2 ikinci dalga, P3 son dalga; hepsi çalışır teslim edilir).

### 01 Kullanıcı ve yetki (P1)
- **FR-01.1** Sistem 7 rolü desteklemeli ve bir kullanıcıya etkinlik bazlı birden çok rol atanabilmeli.
- **FR-01.2** Sistem her istekte rol + etkinlik + kaynak sahipliğini sunucu tarafında kontrol etmeli; yetkisiz etkinlik verisi 403 dönmeli.
- **FR-01.3** Sistem kullanıcıyı aktif/pasif yapabilmeli; pasif kullanıcı oturum açamamalı.
- **FR-01.4** Kullanıcı profilini görüntüleyip güncelleyebilmeli ve şifresini değiştirebilmeli.
- **FR-01.5** Birden çok rolü olan kullanıcı panel arasında "rol değiştir" ile geçebilmeli.
- **FR-01.6** Kullanıcı profilinde ad ve telefonunu düzenleyebilmeli. Ekip üyesi ayrıca unvan, kısa tanıtım ve vitrinde görünme rızasını düzenleyebilmeli. Telefon ve e-posta vitrinde gösterilmemeli.

### 02 Etkinlik ve görsel tema (P1)
- **FR-02.1** Organizatör etkinliği taslak/yayında/arşiv durumlarında yönetebilmeli ve mevcut etkinliği kopyalayabilmeli.
- **FR-02.2** Etkinlik aşamaları (tarih aralıklı), kontenjan, SSS ve geri sayım hedefleri tanımlanabilmeli.
- **FR-02.3** Etkinlik teması (logo, renk, font, düzen) sürümlü saklanmalı; yeni sürüm yalnızca kendi etkinliğini etkilemeli, eski sürümler değişmemeli.
- **FR-02.4** Tema editörü kaydetmeden önce ön izleme göstermeli.
- **FR-02.5** Vitrin açılışı yayındaki etkinliğin aşamalarını, duyurularını ve sıradaki tarihe geri sayımı veritabanından göstermeli.
- **FR-02.6** Etkinliğin konumu, iletişim e-postası ve kuralları tanımlanıp vitrinde gösterilebilmeli.
- **FR-02.7** Vitrinde organizatörler ve eğitmenler listelenmeli; yalnızca profilini açanlar görünmeli. Kontenjan, ekip, sponsor, SSS ve kurallar bölümleri ayarlardan gizlenebilmeli; gizli bölümün verisi istemciye gönderilmemeli.
- **FR-02.8** Organizatör vitrini yayına almadan önce ön izleyebilmeli; ön izleme yetkisizlere 404 dönmeli.

### 03 Başvuru formu (P1)
- **FR-03.1** Başvuru yalnızca etkinliğin başvuru penceresi açıkken kabul edilmeli.
- **FR-03.2** Aynı öğrenci numarasıyla aynı etkinliğe ikinci başvuru veritabanı kısıtıyla reddedilmeli.
- **FR-03.3** E-posta BAÜN alan adında olmalı (`@ogr.balikesir.edu.tr` / `@balikesir.edu.tr`).
- **FR-03.4** Organizatör etkinlik bazlı dinamik (isteğe bağlı/zorunlu) alan tanımlayabilmeli.
- **FR-03.5** Transkript yalnızca PDF, en fazla 10 MB, imza (magic byte) kontrolüyle yüklenmeli.
- **FR-03.6** Başvuru sahibi başvuru durumunu Lobi'den görebilmeli.
- **FR-03.7** Genel not ortalaması (0,00–4,00) ve kategori (programcı/tasarımcı) zorunlu; portfolyo, önceki deneyim, teknolojiler ve motivasyon isteğe bağlı olmalı. Fakülte/bölüm listesi etkinlik ayarlarından gelmeli.
- **FR-03.8** E-posta sahipliği takip bağlantısıyla, öğrenci durumu organizatörün transkript incelemesiyle doğrulanmalı (OBS yok sayılır); ikisi olmadan kabul verilmemeli.
- **FR-03.9** Başvuru sahibi başvuru süresi içinde ve karar verilmeden başvurusunu güncelleyebilmeli; öğrenci no ve e-posta değişmez.

### 04 Aday değerlendirme (P1)
- **FR-04.1** Organizatör adayları fakülte, sınıf, durum ve puana göre filtreleyip sıralayabilmeli.
- **FR-04.2** Değerlendiriciler ağırlıklı kriterlerle bağımsız puan verebilmeli; nihai puan ağırlıklı ortalama olmalı.
- **FR-04.3** 2.–3. sınıf öğrenciler ve önceki yıl reddedilen adaylar yapılandırılabilir öncelik puanı almalı.
- **FR-04.4** GitHub profil verisi arka plan işinde çekilmeli; GitHub kesintisi başvuru ve değerlendirmeyi durdurmamalı.
- **FR-04.5** Sistem asil/yedek listesi oluşturup CSV/Excel olarak dışa aktarabilmeli.
- **FR-04.6** Tek tek verilen (manuel) kararlar gerekçe istemeli ve denetim kaydına yazılmalı; aday listesi AGNO ve kategoriye göre süzülüp sıralanabilmeli, AGNO ayarlanabilir katkıyla puana eklenebilmeli.
- **FR-04.7** Programcı/tasarımcı kontenjanı tanımlanabilmeli; asil liste ve kabul kategori başına sınırlanmalı, kabul edilenin takım becerisi kategorisinden gelmeli.

### 05 Kabul ve katılım onayı (P1)
- **FR-05.1** Kabul, kontenjanı transaction ve satır kilidiyle kontrol etmeli; eş zamanlı kabuller kotayı aşmamalı.
- **FR-05.2** Kabul edilen aday için hesap otomatik oluşmalı ve tek kullanımlık, süreli aktivasyon bağlantısı gönderilmeli.
- **FR-05.3** E-postalar outbox üzerinden gönderilmeli; hata durumunda kabul kaydı korunmalı ve yeniden denenmeli.
- **FR-05.4** Aday son tarihe kadar katılımı onaylamalı; onaylamayan yerine sıradaki yedek davet edilmeli.
- **FR-05.5** İlk girişte şifre değişikliği zorunlu olmalı.

### 06 Eğitim kampı (P2)
- **FR-06.1** Organizatör çok eğitmenli oturumları takvimde planlayabilmeli; değişiklikte katılımcılar bildirim almalı.
- **FR-06.2** Eğitmen materyal yükleyebilmeli; katılımcı soru sorabilmeli ve oturumu değerlendirebilmeli.

### 07 Eğitmen ücretleri (P1)
- **FR-07.1** Kişi ve eğitim bazlı tarife tanımlanabilmeli; hakediş gerçekleşen onaylı süreden otomatik hesaplanmalı.
- **FR-07.2** Onaylanmış hakediş tarife değişse de değişmemeli; düzeltme yeni kayıt olarak eklenmeli.
- **FR-07.3** Süre düzeltmeleri denetim kaydına yazılmalı.
- **FR-07.4** Eğitmen yalnızca kendi hakedişini görebilmeli.

### 08 Yoklama (P1)
- **FR-08.1** Eğitmen süreli QR kod üretebilmeli; süresi dolmuş QR reddedilmeli.
- **FR-08.2** Aynı oturuma mükerrer yoklama veritabanı kısıtıyla reddedilmeli.
- **FR-08.3** Manuel yoklama, geç/mazeretli durumları ve değişiklik geçmişi tutulmalı.
- **FR-08.4** Devam oranı hesaplanmalı; eşiğin altına düşen katılımcı uyarılmalı.

### 09 Yaratıcı girdiler (P2)
- **FR-09.1** Katılımcı yapılandırılabilir sayıda kavram, renk ve cümle girdisini son tarihe kadar gönderebilmeli; girdiler diğer katılımcılara gizli olmalı.

### 10 Takım oluşturma (P1)
- **FR-10.1** Sistem kurala uygun (ör. takım başına en az bir tasarımcı) dengeli rastgele takım üretmeli; ön izleme ve yeniden oluşturma sunmalı.
- **FR-10.2** Kural karşılanamıyorsa takım üretilmemeli ve neden açıklanmalı.
- **FR-10.3** Manuel değişiklik gerekçe ister ve geçmişe yazılır; takımdan ayrılan üyenin takım alanı yetkileri anında kalkmalı.

### 11 Game Jam süreci (P1)
- **FR-11.1** Yarışma teması açıklanma zamanından önce hiçbir API'den okunamamalı; zamanında otomatik açıklanmalı.
- **FR-11.2** Jam geri sayımı ve organizatörün süre uzatması desteklenmeli.
- **FR-11.3** Takım görevleri, devlog ve destek talebi oluşturabilmeli.

### 12 Oyun teslim (P1)
- **FR-12.1** Takım oyununu sürümlerle kaydedebilmeli; son tarihten sonra teslim ve değişiklik reddedilmeli.
- **FR-12.2** Takım teslimi kesinleştirebilmeli; yayın organizatör onayıyla olmalı.
- **FR-12.3** HTML5 oyunlar ayrı alan adında, `sandbox="allow-scripts"` iframe içinde çalışmalı; ana sitenin çerez ve verilerine erişememeli.
- **FR-12.4** Oyun kaydı tür, motor, teknolojiler, oynanış talimatları, kaynak kodu (https) ve tanıtım videosu bağlantısı ile üyelerin oyundaki görevlerini içermeli.
- **FR-12.5** Takım kapak, en çok 6 ekran görüntüsü ve tanıtım videosu yükleyebilmeli. Dosya türü içerikten tanınmalı ve meta verisi silinmeli. Yayında olmayan oyunun dosyaları yalnızca takıma, organizatöre ve jüriye açılmalı; herkese açık sayfada soyadı kısaltılmalı.

### 13 Jüri değerlendirmesi (P1)
- **FR-13.1** Kriterler ve ağırlıklar dinamik olmalı; ağırlık toplamı 100 değilse reddedilmeli.
- **FR-13.2** Jüri taslak puan ve geri bildirim kaydedebilmeli; yalnızca kendi puanını değiştirebilmeli.
- **FR-13.3** Eksik puanlar takip edilmeli; eşitlik kuralı ve çoklu ödül desteklenmeli; sonuç planlı zamanda açıklanmalı.
- **FR-13.4** Halkın favorisi oylamasında kişi başına tek oy olmalı ve eş zamanlı oylar tutarlı sayılmalı.

### 14 Duyuru ve bildirim (P2)
- **FR-14.1** Rol ve etkinlik hedefli, planlı yayınlanan duyurular uygulama içi ve e-posta ile iletilmeli; okunma durumu tutulmalı.
- **FR-14.2** E-posta şablonları ve son tarih hatırlatmaları yapılandırılabilmeli.

### 15 Medya ve sosyal (P3)
- **FR-15.1** Katılımcılar fotoğraf/video paylaşabilmeli, beğeni/yorum/etiket/şikayet yapabilmeli; organizatör moderasyon yapmalı; canlı duvar onaylı içeriği göstermeli.
- **FR-15.2** Paylaşım herkese açık ya da yalnızca etkinlik üyelerine olabilmeli. Etkinliğe özel içerik üye olmayana 404 dönmeli; canlı duvarda ve arşivde yer almamalı. Görünürlüğü paylaşan ya da moderatör değiştirebilmeli.
- **FR-15.3** Paylaşımda yalnızca bu etkinliğin kişi ve takımları etiketlenebilmeli. Kişi etiketi yalnızca üyelere, kısaltılmış adla görünmeli. Etiketlenen kişi etiketini kaldırabilmeli; duvar takıma ve "etiketlendiklerim"e göre süzülebilmeli.

### 16 Sertifika (P2)
- **FR-16.1** Koşulu sağlayanlara şablondan PDF sertifika otomatik tanımlanmalı; numara ve QR ile herkese açık doğrulanabilmeli.
- **FR-16.2** İptal edilen sertifika doğrulamada geçersiz görünmeli.
- **FR-16.3** Organizatör her belge türü için başlık ve gövde şablonu (yalnızca `{etkinlik}` ve `{detay}` yer tutucuları) tanımlayıp PDF ön izlemesi alabilmeli; metin tanımlama anında belgeye dondurulmalı.

### 17 Sponsor ve bütçe (P3)
- **FR-17.1** Sponsor, gelir/gider, eğitmen maliyeti, envanter ve ikram kaydı tutulmalı; maliyet raporu üretilmeli.
- **FR-17.2** Organizatör çalışma alanları (ad, kapasite, not) tanımlayıp takımlara elle ya da otomatik atayabilmeli; dolu alana atama reddedilmeli; takım yerini takım üssünde görmeli.
- **FR-17.3** Organizatör ekip üyelerine (organizatör, eğitmen, jüri) son tarihli görev atayabilmeli; durumu atanan kişi panelinden ya da organizatör güncelleyebilmeli.

### 18 Etkinlik arşivi (P2)
- **FR-18.1** Arşivlenen etkinlik kendi tema sürümüyle kalıcı sayfada oyunlar, kazananlar, medya ve istatistiklerle gösterilmeli; kişisel veri yayımlanmamalı.
- **FR-18.2** Arşiv sayfası konumu, eğitim programını, ekibi, sponsorları ve yarışma temasını göstermeli; tema yalnızca açıklandıysa görünmeli.

### 19 Yönetim paneli (P2)
- **FR-19.1** Başvuru, devam, hakediş, teslim, jüri ve bütçe raporları etkinlik ve yıllar arası görüntülenmeli; Excel/CSV/PDF dışa aktarılabilmeli.

### 21 Depolama ve veri saklama (P2)
- **FR-21.1** Kişi başı medya ve takım başı oyun depolama kotası etkinlik ayarından okunmalı; aşan yükleme reddedilmeli; organizatör kullanımı görmeli.
- **FR-21.2** Transkriptler etkinlik bitişinden, reddedilen/gizlenen medya moderasyondan sonra ayarlanan süre geçince zamanlayıcıyla silinmeli; denetim kaydına yalnızca sayılar yazılmalı.
- **FR-21.3** Saklama politikası herkese açık bir sayfada yayımlanmalı.

### 20 Yapılandırma ilkesi (P1)
- **FR-20.1** Kontenjan, öncelik puanları, form alanları, takım kuralı, devam eşiği, girdi sayıları, ücret, kriter, sertifika koşulu, tarihler ve tema etkinlik bazlı ayardan okunmalı; kodda sabit değer olmamalı.

## 3. Fonksiyonel olmayan gereksinimler

| Kimlik | Gereksinim |
| --- | --- |
| NFR-SEC.1 | Parolalar Argon2id ile saklanır; çerezler HttpOnly + Secure + SameSite. |
| NFR-SEC.2 | Başarısız girişlerde hız sınırı ve geçici kilit. |
| NFR-SEC.3 | Tek kullanımlık, süreli aktivasyon/sıfırlama belirteçleri. |
| NFR-SEC.4 | Merkezi `can()` ile IDOR/BOLA önleme. |
| NFR-SEC.5 | Zod doğrulama, parametreli sorgu, CSP, CSRF koruması, güvenlik başlıkları. |
| NFR-SEC.6 | Dosya türü + imza + boyut kontrolü; özel kova ve imzalı süreli bağlantı. |
| NFR-SEC.7 | Kişisel veri loglarda maskeli, arşivde yayımlanmaz; kritik işlemler `AuditLog`'a yazılır. |
| NFR-UX.1 | WCAG AA kontrast, klavyeyle tam kullanım, görünür odak halkası, "içeriğe atla". |
| NFR-UX.2 | `prefers-reduced-motion` ve "Hareket: KAPALI" tüm animasyonları durdurur. |
| NFR-UX.3 | Başvuru ve QR yoklama mobilde tek elle kullanılabilir. |
| NFR-UX.4 | Her veri ekranı yükleniyor/boş/hata/başarı durumlarını içerir. |
| NFR-PERF.1 | 100 eş zamanlı başvuru gönderiminde hata oranı %1'in altında; ölçüm test raporunda. |
| NFR-OPS.1 | Git'te anlamlı commit geçmişi, `.env` depoda yok, CI her push'ta testleri koşar. |
| NFR-OPS.2 | HTTPS canlı ortam, yedekleme/geri yükleme, her rol için demo hesap, 3 örnek etkinlik. |

## 4. Kullanım senaryoları (uçtan uca)

- **UC-01** Başvuru gönder ve durumu gör (FR-03.1–03.6).
- **UC-02** Kabul, ilk giriş ve şifre değiştirme (FR-05.1–05.5).
- **UC-03** Takım olarak oyun teslim et ve jüri puanlasın (FR-12.1–12.2, FR-13.1–13.2).

## 5. İzlenebilirlik matrisi (RTM)

| AT | Beklenen davranış | FR / NFR | Test dosyası | Durum |
| --- | --- | --- | --- | --- |
| AT-01 | Mükerrer başvuru reddi | FR-03.2 | `tests/acceptance/AT-01-duplicate-application.test.ts` | geçti |
| AT-02 | Eş zamanlı kabul kotayı aşmaz | FR-05.1 | `tests/acceptance/AT-02-quota-lock.test.ts` | geçti (PGlite; Postgres'te tekrar) |
| AT-03 | Önceki yıl reddedilen önceliklenir | FR-04.3 | `tests/acceptance/AT-03-previous-rejection-priority.test.ts` | geçti |
| AT-04 | E-posta hatasında kabul korunur | FR-05.3 | `tests/acceptance/AT-04-email-failure.test.ts` | geçti |
| AT-05 | Geçici kimlik ikinci kez kullanılamaz | FR-05.2, NFR-SEC.3 | `tests/acceptance/AT-05-one-time-token.test.ts` | geçti (2026-12-09) |
| AT-06 | Başkasının transkriptine 403 | FR-01.2, NFR-SEC.6 | `tests/acceptance/AT-06-transcript-access.test.ts` | geçti (2026-12-09) |
| AT-07 | Yetkisiz etkinlik verisine erişim reddi | FR-01.2, NFR-SEC.4 | `tests/acceptance/AT-07-event-scoped-access.test.ts`, `tests/unit/can.test.ts` | geçti (2026-12-09) |
| AT-08 | Süresi dolmuş QR reddi | FR-08.1 | `tests/acceptance/AT-08-expired-qr.test.ts` | geçti |
| AT-09 | Mükerrer yoklama reddi | FR-08.2 | `tests/acceptance/AT-09-duplicate-attendance.test.ts` | geçti |
| AT-10 | Yetersiz tasarımcıda takım üretilmez | FR-10.2 | `tests/acceptance/AT-10-insufficient-designers.test.ts` | geçti |
| AT-11 | Tema açıklanmadan okunamaz | FR-11.1 | `tests/acceptance/AT-11-theme-secrecy.test.ts` | geçti |
| AT-12 | Ayrılan üyenin yetkisi kalkar | FR-10.3 | `tests/acceptance/AT-12-removed-member-access.test.ts` | geçti |
| AT-13 | Son tarihten sonra teslim engeli | FR-12.1 | `tests/acceptance/AT-13-late-submission.test.ts`, `tests/unit/games.test.ts` | geçti |
| AT-14 | Jüri başkasının puanını değiştiremez | FR-13.2 | `tests/acceptance/AT-14-jury-own-scores.test.ts` | geçti |
| AT-15 | Geçersiz ağırlık toplamı reddi | FR-13.1 | `tests/acceptance/AT-15-criteria-weights.test.ts`, `tests/unit/event-settings.test.ts` (servis) | geçti (puanlama ve sonuç hesabı FEAT-11'de bu ağırlıkları kullanır) |
| AT-16 | Tarife değişince onaylı hakediş değişmez | FR-07.2 | `tests/acceptance/AT-16-approved-payout-frozen.test.ts` | geçti |
| AT-17 | Süre düzeltmesi denetim kaydında | FR-07.3, NFR-SEC.7 | `tests/acceptance/AT-17-duration-correction-audit.test.ts` | geçti |
| AT-18 | Eğitmen başkasının ücretini okuyamaz | FR-07.4 | `tests/acceptance/AT-18-payout-privacy.test.ts`, `tests/unit/can.test.ts` | geçti |
| AT-19 | Zararlı/izinsiz dosya reddi | FR-03.5, NFR-SEC.6 | `tests/acceptance/AT-19-file-validation.test.ts` | geçti (2026-12-09) |
| AT-20 | Yeni tema eski etkinliği etkilemez | FR-02.3 | `tests/acceptance/AT-20-theme-isolation.test.ts`, `tests/unit/event-admin.test.ts` (kopyalama, tema doğrulama), `tests/unit/archive.test.ts` (arşiv kendi temasını korur) | geçti (2026-12-12 arşivle yeniden) |
| AT-21 | GitHub kesintisinde süreç sürer | FR-04.4 | `tests/acceptance/AT-21-github-outage.test.ts` | geçti |
| AT-22 | İptal edilen belge geçersiz | FR-16.2 | `tests/acceptance/AT-22-revoked-certificate.test.ts`, `tests/unit/certificates.test.ts` + tarayıcıda uçtan uca (test raporu, FEAT-15) | geçti (2026-12-11) |
| AT-23 | HTML5 oyun ana site verisine erişemez | FR-12.3 | `tests/acceptance/AT-23-game-isolation.test.ts` + tarayıcıda kötü niyetli oyunla uçtan uca (test raporu, FEAT-10) | geçti |
| AT-24 | Eş zamanlı halk oyları tutarlı | FR-13.4 | `tests/acceptance/AT-24-concurrent-votes.test.ts` | geçti (PGlite; Postgres'te AT-02 ile birlikte tekrar edilecek) |

NFR kanıtları (FEAT-22): NFR-SEC.5 CSP → `src/proxy.ts`, `tests/unit/csp.test.ts` + tarayıcıda tüm rollerle 0 ihlal; NFR-PERF.1 → `tests/perf/NFR-PERF-1-concurrent-applications.test.ts` (100 eş zamanlı, 0 hata) + `scripts/load-test.mjs`; NFR-OPS.2 yedek/geri yükleme → `tests/unit/backup.test.ts`, `scripts/backup.ts`, `scripts/restore.ts`; demo hesaplar → `npm run db:demo`; kurulum → `docs/deployment.md`; durum: geçti (2026-12-13), HTTPS canlı ortam aşama 13'te.

AT dışı FR kapsamı: FR-16.3, FR-17.2–17.3 ve FR-21.1–21.3 (belge şablonu, çalışma alanı, ekip görevleri, depolama kotası, saklama süresi, FEAT-27) → `tests/unit/operations.test.ts` + tarayıcıda uçtan uca (2026-12-15); FR-15.2–15.3 (medya görünürlüğü, kişi/takım etiketi, FEAT-26) → `tests/unit/media-visibility.test.ts` + tarayıcıda uçtan uca (2026-12-15); FR-12.4–12.5 (oyun künyesi, görseller, video, üye görevleri, FEAT-25) → `tests/unit/game-details.test.ts` + `tests/unit/seed-demo.test.ts` + tarayıcıda uçtan uca (2026-12-14); FR-01.6, FR-02.6–02.8 ve FR-18.2 (profil, etkinlik bilgisi, ekip, görünürlük, ön izleme, arşiv bölümleri, FEAT-24) → `tests/unit/event-info-profile.test.ts` + `tests/unit/seed-demo.test.ts` + tarayıcıda uçtan uca (2026-12-14); FR-03.7–03.9 ve FR-04.6–04.7 (ödev uyumu: AGNO, kategori, doğrulama, güncelleme, gerekçe, kategori kontenjanı, FEAT-23) → `tests/unit/application-compliance.test.ts` + tarayıcıda uçtan uca (2026-12-14); FR-06.1–06.2 (eğitim kampı, FEAT-12) → `tests/unit/training.test.ts`; FR-09.1 (yaratıcı girdiler, FEAT-13) → `tests/unit/creative.test.ts`; FR-14.1–14.2 (duyuru, şablon, hatırlatma, FEAT-14) → `tests/unit/notifications.test.ts`; FR-16.1 (koşula göre PDF sertifika, numara ve QR ile doğrulama, FEAT-15) → `tests/unit/certificates.test.ts`; FR-18.1 (arşiv, Hall of Fame, kişisel veri yok, FEAT-16; arşiv medyası FEAT-20) → `tests/unit/archive.test.ts`; FR-15.1 (medya duvarı, beğeni/yorum/etiket/şikâyet, moderasyon, canlı duvar, meta veri temizliği, FEAT-20) → `tests/unit/media.test.ts` + `tests/unit/media-files.test.ts`; FR-19.1 (kontrol odası raporları, yıllar arası, Excel/CSV/PDF, FEAT-17; gelir/gider/bakiye FEAT-21) → `tests/unit/reports.test.ts` + `tests/unit/budget.test.ts`; FR-17.1 (sponsor, gelir/gider, eğitmen maliyeti, envanter ve görev dağılımı, ikram, maliyet raporu, FEAT-21) → `tests/unit/budget.test.ts`; SCR-02 kampüs haritası (FR-02.5 verisi, arşiv kapısı, FEAT-18) → `tests/unit/campus-map.test.ts` + tarayıcıda elle; SCR-07 oyuncu paneli (FR-06, 08, 09, 14 özeti, FEAT-19) → `tests/unit/player.test.ts`; durum: geçti (2026-12-11).

Kalite kontrolü: 24 AT'nin tümü en az bir FR'ye bağlı; 12 P1 modülünün her birinin FR'si var.

## 6. Açık sorular

- Teslim tarihi ve proje bireysel mi takım mı?
- Canlıya alma platformu (üniversite sunucusu / bulut)?
- Önceki yıl reddedilen adayın tanınması için anahtar: öğrenci no mu, e-posta mı? (Varsayım: öğrenci no.)
- Takım kuralı yalnızca "en az bir tasarımcı" mı, yoksa sınıf/bölüm dengesi de mi? (Varsayım: yapılandırılabilir kurallar listesi.)
- Halkın favorisi oylamasına kim katılabilir: yalnızca oturum açmış kullanıcılar mı? (Varsayım: evet, kişi başına tek oy.)
