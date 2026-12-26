# Uygulama Planı

Sürüm 0.1 · 8 Aralık 2026 · Sıra: P1 çekirdek akış (başvurudan jüriye) → P2 → P3. Her FEAT dikey dilimdir: şema + servis + ekran + AT.

| FEAT | Ad | Modüller | SCR | AT | Öncelik | Durum |
| --- | --- | --- | --- | --- | --- | --- |
| FEAT-00 | Walking skeleton: tokenlar, sahne, açılış DB'den, `can()`, test altyapısı, CI | 02, 20 | SCR-01 | AT-15, AT-20 | P1 | bitti |
| FEAT-01 | Kimlik: giriş, oturum, Argon2id, hız sınırı, rol değiştir, şifre işlemleri | 01, 22 | SCR-04, 30 | AT-05, AT-07 | P1 | bitti (2026-12-09) |
| FEAT-02 | Başvuru formu ve Lobi durumu, transkript yükleme | 03, 24 | SCR-05, 06 | AT-01, AT-06, AT-19 | P1 | bitti (2026-12-09) |
| FEAT-03 | Etkinlik ve tema editörü, yapılandırma merkezi | 02, 20 | SCR-21, 29 | AT-20 | P1 | bitti (2026-12-09) |
| FEAT-04 | Aday değerlendirme, öncelik kuralları, GitHub adaptörü, dışa aktarma | 04 | SCR-22 | AT-03, AT-21 | P1 | bitti |
| FEAT-05 | Kabul, kontenjan kilidi, e-posta outbox, katılım onayı, yedek daveti | 05 | SCR-06, 23 | AT-02, AT-04, AT-05 | P1 | bitti |
| FEAT-06 | Yoklama: süreli QR, manuel, devam oranı | 08 | SCR-09 | AT-08, AT-09 | P1 | bitti |
| FEAT-07 | Eğitmen ücretleri ve hakediş | 07 | SCR-24 | AT-16, AT-17, AT-18 | P1 | bitti |
| FEAT-08 | Takım oluşturma | 10 | SCR-25, 11 | AT-10, AT-12 | P1 | bitti |
| FEAT-09 | Game Jam süreci: tema açılışı, geri sayım, görev, devlog, destek | 11 | SCR-12, 11 | AT-11 | P1 | bitti |
| FEAT-10 | Oyun teslimi ve izole HTML5 oynatıcı | 12 | SCR-13, 14 | AT-13, AT-23 | P1 | bitti |
| FEAT-11 | Jüri, kriterler, sonuçlar, halkın favorisi | 13 | SCR-15, 16, 26 | AT-14, AT-15, AT-24 | P1 | bitti |
| FEAT-12 | Eğitim kampı | 06 | SCR-08 | — | P2 | bitti |
| FEAT-13 | Yaratıcı girdiler | 09 | SCR-10 | — | P2 | bitti |
| FEAT-14 | Duyuru ve bildirim | 14 | SCR-27, 07 | — | P2 | bitti (SCR-07: zil ve bildirim kutusu; panelin çapa tasarımı FEAT-19) |
| FEAT-15 | Sertifika ve doğrulama | 16 | SCR-18 | AT-22 | P2 | bitti (SCR-18: /sertifika doğrulama, /sertifikalarim, Sertifikalar sekmesi; bağımlılıksız PDF) |
| FEAT-16 | Etkinlik arşivi ve Hall of Fame | 18 | SCR-19, 16 | AT-20 | P2 | bitti (2026-12-12) |
| FEAT-17 | Yönetim paneli ve raporlar | 19 | SCR-20 | — | P2 | kaldırıldı (2026-12-26, ödevde yok, kullanıcı kararı) |
| FEAT-18 | Piksel Kampüs Haritası | 02, 18 | SCR-02 | — | P2 | kaldırıldı (2026-12-26, ödevde yok, kullanıcı kararı) |
| FEAT-19 | Oyuncu paneli (çapa ekran) | 06, 08, 09, 14 | SCR-07 | — | P2 | bitti (2026-12-13) |
| FEAT-20 | Medya ve sosyal | 15 | SCR-17 | — | P3 | bitti (2026-12-13) |
| FEAT-21 | Sponsor, bütçe, envanter | 17 | SCR-28 | — | P3 | bitti (2026-12-13) |
| FEAT-22 | Canlıya alma, demo hesaplar, güvenlik taraması, performans | 27 | — | — | P1 | bitti (2026-12-13): hazırlık; canlı adres initial-deployment aşamasında |
| FEAT-23 | Başvuru ve seçimde ödev uyumu: AGNO, kategori, doğrulama, güncelleme, gerekçe, kategori kontenjanı | 02, 03, 04, 10 | SCR-05, 06, 22, 29 | — | P1 | bitti (2026-12-14) |
| FEAT-24 | Etkinlik konumu/iletişim/kurallar, ekip listesi, görünürlük, yayın ön izlemesi, profil düzenleme, arşiv bölümleri | 01, 02, 18 | SCR-01, 04, 19, 29 | — | P1 | bitti (2026-12-14) |
| FEAT-25 | Oyun kaydı ayrıntıları: tür, motor, teknolojiler, kapak, ekran görüntüleri, video, kaynak kodu, talimatlar, üye görevleri | 12 | SCR-13, 14, 15 | — | P1 | bitti (2026-12-14) |
| FEAT-26 | Medyada kişi/takım etiketleme ve görünürlük | 15 | SCR-17 | — | P2 | bitti (2026-12-15) |
| FEAT-27 | Çalışma alanı tahsisi, organizatör görevleri, belge şablonları, depolama kotası ve saklama politikası | 16, 17, 21 (ödev 24) | SCR-28, 29 | — | P2 | bitti (2026-12-15) |

## Walking skeleton (FEAT-00) tanımı

- `tokens.json` → `tokens.css`, fontlar yerel, 3 tema + hareket tercihi.
- SCR-01 açılış yayındaki etkinliği, aşamaları ve duyuruları veritabanından okur.
- `can()` ve hata sınıfları; servis katmanı kuralları.
- Vitest + bellek içi PGlite; seed ile 3 örnek etkinlik (açık, kamp/yarışma, arşiv).
- GitHub Actions: typecheck + test.

## Not

FEAT-22'nin canlı adres kısmı erken alınır (tasarım dokümanı yol haritası aşama 2): FEAT-01 bitince ilk deploy.
