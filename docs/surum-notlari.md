# DINO JAM: Sürüm notları

Git deposu yereldedir. Her özellik `feat(FEAT-xx)` commit'leriyle geliştirildi. FEAT-15 ayrı dalda geliştirilip `merge:` commit'iyle birleştirildi; diğer özellikler doğrudan `main` dalına commit'lendi. Ayrıntılı test sonuçları `docs/test-report.md` dosyasında.

## 1.0.0-rc1 (2026-12-15): canlıya alma adayı

- Ödev metnindeki 27 maddeden 26'sı karşılandı. Madde 27'nin uzak GitHub deposu ve canlı HTTPS adres kısmı canlıya alma aşamasında yapılacak. Eşleme `docs/odev-uyum-denetimi.md` dosyasında.
- 24/24 kabul testi geçti; tam takım 61 dosya / 310 test.
- Canlı adres henüz yok: barındırma seçimi ve onay bekleniyor (`docs/deployment.md`).

## Özellikler

- **FEAT-00–02** (2026-12-09): iskelet, kimlik ve başvuru.
- **FEAT-03** (2026-12-09): etkinlik ve tema editörü (SCR-21), yapılandırma merkezi (SCR-29)
- **FEAT-04** (2026-12-09): aday değerlendirme ekranları (SCR-22), GitHub yenileme, CSV ve doğrulama
- **FEAT-05** (2026-12-09): kabul ve davet ekranı (SCR-23), aday kartı kararları, Lobi davetiyesi
- **FEAT-06** (2026-12-09): QR yoklama ekranları (SCR-09), yönetim yoklama sekmesi, panel kartları
- **FEAT-07** (2026-12-09): hakediş ekranı (SCR-24), CSV raporu, eğitmen panel kartı
- **FEAT-08** (2026-12-09): takım oluşturucu (SCR-25), takım üssü (SCR-11), jam rolü ve takım kartları
- **FEAT-09** (2026-12-09): jam arenası (SCR-12), takım panosu, destek kutusu, Jam sekmesi ve panel kartları
- **FEAT-10** (2026-12-10): oyun teslim ekranı (SCR-13), oyun sayfası ve izole oynatıcı (SCR-14), Oyunlar sekmesi
- **FEAT-11** (2026-12-10): jüri masası (SCR-15), jüri yönetimi (SCR-26), sonuçlar (SCR-16), oyunlar listesi ve halkın favorisi oylaması
- **FEAT-12** (2026-12-10): eğitim takvimi (SCR-08), oturum detayı, Eğitim sekmesi, materyal indirme, panel kartı
- **FEAT-13** (2026-12-10): yaratıcı girdiler (SCR-10), piksel renk seçici, Girdiler sekmesi, takım sandığı, panel kartı
- **FEAT-14** (2026-12-10): duyurular ve e-posta şablonları (SCR-27), HUD zili, bildirim kutusu, dakikalık iş saati
- **FEAT-15** (2026-12-11): SCR-18 sertifika doğrulama, Sertifikalarım ve Sertifikalar sekmesi; PDF indirme; belgeler
- **FEAT-16** (2026-12-12): etkinlik arşivi ve Hall of Fame (SCR-19): yıl filtreli arşiv listesi, kendi temasıyla arşiv sayfası, istatistik, kürsü ve ödüller, kayıtlı oyunlar; kişisel veri yok
- **FEAT-17** (2026-12-13): kontrol odası raporları (SCR-20): başvuru, devam, teslim, jüri ve bütçe özeti; yıllar arası karşılaştırma; bağımlılıksız Excel/CSV/PDF dışa aktarma, denetim kaydı, kişisel veri yok
- **FEAT-18** (2026-12-13): Piksel Kampüs Haritası (SCR-02): Dino ok tuşları/WASD/tıklama ile kampüste yürür, kapıda canlı bilgi kartı ve Enter ile gidiş; mobil yön düğmeleri; haritasız düz liste
- **FEAT-19** (2026-12-13): oyuncu paneli (SCR-07 çapa ekran): envanter menüsü, HUD şeridi, 4 ilerleme çubuğu, sıradaki görev, takım, duyurular, başarımlar ve BAŞARIM AÇILDI DinoToast
- **FEAT-20** (2026-12-13): medya duvarı (SCR-17): fotoğraf/video paylaşımı, beğeni, yorum, konu etiketi, şikâyet; organizatör moderasyonu; canlı duvar arcade ekranı; yüklemede konum ve cihaz meta verisi silinir; Park kapısı ve arşiv medyası
- **FEAT-21** (2026-12-13): sponsor, bütçe ve envanter (SCR-28): sponsorlar, gelir/gider, envanter ve görev dağılımı, ikram planı; maliyet raporu (gelir, gider kalemleri, bakiye, katılımcı başına) rapor ve dışa aktarmada; vitrin sponsor şeridi
- **FEAT-22** (2026-12-13): canlıya alma hazırlığı: nonce'lu CSP ve güvenlik başlıkları, sağlık ucu, yedekleme/geri yükleme ve demo hesap komutları, 100 eş zamanlı başvuru performans testi, HTTP yük testi betiği, CI'da üretim derlemesi ve bağımlılık denetimi, kurulum kılavuzu
- **FEAT-23** (2026-12-14): başvuru ve seçimde ödev uyumu: zorunlu AGNO ve programcı/tasarımcı kategorisi; isteğe bağlı portfolyo, deneyim, teknolojiler; ayardan fakülte/bölüm listesi; takip bağlantısıyla e-posta, transkriptle öğrencilik doğrulaması; süre içinde başvuru güncelleme; gerekçeli manuel karar; AGNO süzme/sıralama/katkı; kategori kontenjanı ve takım becerisi; ödev uyum denetimi belgesi
- **FEAT-24** (2026-12-14): etkinlik bilgisi ve profil: konum, iletişim e-postası, kurallar; vitrinde ekip listesi (rızaya bağlı, e-posta/telefon yok); bölüm görünürlük ayarları (gizli bölüm verisi gönderilmez); yetkiye bağlı yayın ön izlemesi; profil düzenleme; arşivde konum, tema, eğitim programı, ekip, sponsorlar
- **FEAT-25** (2026-12-15): oyun kaydı ayrıntıları: tür, motor, teknolojiler, oynanış talimatı, kaynak kodu ve tanıtım videosu bağlantısı; kapak, en çok 6 ekran görüntüsü ve video yükleme (meta veri silinir, oyunla aynı erişim kuralı); üyelerin oyundaki görevleri (herkese açık sayfada soyadı kısaltılır); oyun sayfası, jüri masası ve listede künye ve kapak
- **FEAT-26** (2026-12-15): medya görünürlüğü ve etiketler: herkese açık / yalnızca etkinlik üyeleri (canlı duvar, arşiv ve önbellek yalnızca herkese açık içerik); bu etkinliğin kişi ve takımlarını etiketleme (kişi etiketi yalnızca üyelere, kısaltılmış adla); etiketini kaldırma; görünürlüğü paylaşan ya da moderatör değiştirir; takım ve etiketlendiklerim süzgeci
- **FEAT-27** (2026-12-15): belge şablonu, çalışma alanı ve ekip görevleri, depolama kotası ve saklama süresi

## Bilinen sınırlılıklar

Bkz. `docs/deployment.md` bölüm 8.
