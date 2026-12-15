# Ödev metni uyum denetimi

Tarih: 2026-12-14. Kaynak: `Game_Jam_Donem_Projesi.pdf` (27 madde ve 100 puanlık değerlendirme tablosu).

Yöntem: her maddeyi tek tek okuyup koddaki tabloyla, servisle ve ekranla karşılaştırdım. Bu belge yalnızca **eksik ya da kısmen yapılmış** maddeleri listeler; listede olmayanlar kodda vardır ve testlerle doğrulanmıştır (bkz. `docs/srs.md` RTM, `docs/test-report.md`).

Not: Piksel Kampüs Haritası (SCR-02) ödev metninde yok. Tasarım dokümanının "Konsept C" kararıdır; UI/UX "modern ve özgün tasarım" ölçütüne katkı olarak duruyor.

## Eksikler ve plan

| Madde | Ödev metni | Durum | Düzeltme |
| --- | --- | --- | --- |
| 03 | Zorunlu: **genel not ortalaması** | Yoktu | FEAT-23 (bitti) |
| 03 | Zorunlu: **kategori (programcı/tasarımcı)** | Yoktu; katılımcı becerisini kabulden sonra kendisi seçiyordu | FEAT-23 (bitti) |
| 03 | İsteğe bağlı: portfolyo, önceki oyun deneyimi, bilinen teknolojiler, motivasyon | Portfolyo yalnızca dinamik alan; deneyim ve teknoloji yoktu; motivasyon zorunluydu | FEAT-23 (bitti) |
| 03 | Üniversite e-postasının ve öğrenci durumunun doğrulanması (OBS yok sayılır) | Yalnızca alan adı kontrolü vardı | FEAT-23 (bitti): e-postadaki bağlantı açılınca e-posta doğrulanır; organizatör transkripti inceleyip öğrenciliği onaylar; ikisi olmadan kabul yok |
| 03 | Fakülte/bölüm listeleri | Fakülte listesi kodda sabitti | FEAT-23 (bitti): etkinlik ayarlarından |
| 03 | Süre içinde başvuruyu güncelleme | Yoktu | FEAT-23 (bitti): takip bağlantısından, başvuru penceresi açıkken |
| 04 | Gerekçeli manuel seçim | Tek tek kararda gerekçe istenmiyordu | FEAT-23 (bitti) |
| 04 | AGNO ve kategoriye göre filtre/sıralama, dışa aktarmada AGNO | Yoktu | FEAT-23 (bitti) |
| 02 | Programcı/tasarımcı kontenjanları | Tek toplam kontenjan vardı | FEAT-23 (bitti) |
| 10 | Takım dağılımı başvuru kategorisinden | Beceri katılımcıya soruluyordu | FEAT-23 (bitti): kabulde kategori beceriye yazılır |
| 02 | Etkinlik konumu, iletişim bilgisi, kuralları | Alan yoktu | FEAT-24 (bitti): ayrıca vitrinde ekip listesi, bölüm görünürlük ayarları ve yayın ön izlemesi |
| 01 | Profil düzenleme | Yoktu | FEAT-24 (bitti) |
| 18 | Arşivde eğitim programı, ekip, sponsorlar, yarışma teması | Yalnızca oyunlar, sonuçlar, medya, istatistik vardı | FEAT-24 (bitti) |
| 12 | Oyun kaydı: tür, motor, teknolojiler, kapak, ekran görüntüleri, tanıtım videosu, kaynak kodu/GitHub, oynanış talimatları, üyelerin görevleri | Yalnızca ad, açıklama ve oyun dosyası vardı | FEAT-25 (bitti) |
| 15 | Kişi/takım etiketleme, herkese açık / etkinliğe özel görünürlük | Yalnızca konu etiketi vardı; görünürlük seçimi yoktu | FEAT-26 (bitti) |
| 17 | Takım ve çalışma alanı tahsisi; organizatörler arası görev dağılımı ve görev durumu | Envanterde yalnızca sorumlu ve konum vardı | FEAT-27 (bitti) |
| 16 | Etkinlik bazlı belge şablonları | Yalnızca imza bloğu ayarlanabiliyor | FEAT-27 (bitti) |
| 24 | Depolama kotaları, veri saklama/silme politikası | Dosya başına boyut sınırı var; kişi başı kota ve saklama politikası belgede yok | FEAT-27 (bitti) |
| 27 | GitHub deposu, branch/merge, sürüm notları, canlı HTTPS adres | Depo yerel; sürüm notları `docs/surum-notlari.md` (2026-12-15); uzak depo ve canlı HTTPS adres yok | Aşama 13 (initial-deployment), kullanıcı onayıyla |
