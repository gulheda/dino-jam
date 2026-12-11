# FEAT-15 · Ekran tasarımı

## SCR-18a Sertifika doğrula (`/sertifika`, `/sertifika/[kod]`) · Vitrin · Konsept B

- **Üst:** TopBar. "Sertifika Doğrula" menü bağlantısı buraya gelir.
- **Sorgu kartı (HudCard "Belge numarası"):**
  - Tek alan (`font-mono`, büyük harf, `autocomplete=off`) ve "Doğrula" düğmesi.
  - Form GET ile çalışır, JS gerekmez.
  - Yardım metni: "Belgenin altındaki numarayı yaz ya da QR kodu okut."
- **Sonuç (`/sertifika/[kod]`):**
  - **Geçerli:** neon kenarlı piksel çerçeveli kart ve "GEÇERLİ" rozeti. Kartta başlık, ad soyad (`font-display`), ayrıntı, etkinlik, tanımlanma tarihi ve belge no (`font-mono`) var. Yanında doğrulama adresinin QR'ı ve "PDF indir" düğmesi. Diploma tutan Dino (zıplar).
  - **İptal:** kart soluk, kenar `--color-danger`. "GEÇERSİZ · İPTAL EDİLDİ" rozeti ve iptal tarihi gösterilir. PDF düğmesi yoktur. Metin: "Bu belge düzenleyen tarafından iptal edildi; geçerli bir sertifika olarak kabul edilmez." Kritik uyarı olduğu için Dino şaka yapmaz; gösterilmez.
  - **Bulunamadı:** Dino baş kaşır. "Bu numarayla bir belge bulunamadı. Numarayı kontrol edip tekrar dene." Altında sorgu formu tekrar.
  - **Boş (`/sertifika`, kod yok):** Dino diploma tutar; açıklama ve form.
- **Yükleniyor:** `loading.tsx` (Dino koşar).
- **Ekran okuyucu:** sonuç kartı `role="status"`, başlık "Doğrulama sonucu: geçerli/geçersiz".
- **Gizlilik:** sayfa `robots: noindex`. İptal gerekçesi, e-posta ve kullanıcı kimliği gösterilmez.

## SCR-18b Sertifikalarım (`/sertifikalarim`) · Oyuncu

- PanelBar altında belgeler, etkinliğe göre gruplanmış piksel çerçeveli kartlar olarak listelenir. Her kartta şunlar var:
  - başlık ve ayrıntı
  - etkinlik ve tarih
  - belge no
  - rozet: GEÇERLİ ya da İPTAL
  - düğmeler: "PDF indir", "Doğrulama sayfası", "Bağlantıyı kopyala" (doğrulama adresi)
- **İptal edilen belge:** soluk görünür, PDF düğmesi yoktur. "Bu belge iptal edildi" yazar.
- **Boş:** Dino etrafa bakar. Metin: "Henüz sertifikan yok. Etkinlik bitip koşulları sağladığında burada belirir." Asgari devam koşulu varsa o da yazar.
- **Panel kısayolu:** belgesi olan kişinin panelinde "Sertifikalarım" kartı ve geçerli belge sayısı rozeti.

## SCR-18c Sertifikalar sekmesi (`/yonetim/etkinlikler/[id]/sertifikalar`) · Kontrol odası

- EventTabs'ta "Duyurular" ile "Yapılandırma merkezi" arasında "Sertifikalar".
- **Özet kartı:**
  - geçerli, iptal ve bekleyen (koşulu sağlayıp belgesi olmayan) sayıları
  - koşul özeti (asgari devam, oyun teslimi) ve imzacı. "Yapılandırma merkezi ↗" bağlantısı ile düzenlenir.
  - "Koşulu sağlayanlara tanımla (N)" birincil düğmesi. N=0 iken pasiftir ve yanında "Bekleyen yok" yazar.
  - Sonuçlar açıklanınca otomatik tanımlamanın bir kez çalıştığı bilgisi.
- **Elle tanımla formu:** kişi (etkinlikteki roller) ve tür seçilir. İptal edilen belgeyi yeniden düzenlemek de buradan yapılır.
- **Belge tablosu:** kişi, tür/ayrıntı, belge no (doğrulama bağlantısı), tarih, durum rozeti, işlem.
  - İşlem: geçerli belgede "İptal et" açılır formu (gerekçe zorunlu, danger düğme).
  - İptal edilende gerekçe ve iptal tarihi.
- **Boş:** Dino etrafa bakar. Metin: "Henüz belge tanımlanmadı."
- **Hata:** form alan hataları (Alert).
- **Başarı:** "N belge tanımlandı." / "Belge iptal edildi; doğrulamada artık geçersiz görünür."
- **Arşivlenmiş etkinlik:** salt okunur. Düğmeler gizlenir.

## Mobil

- Doğrulama kartı tek sütun, QR altta. Belge numarası satır kırar (`overflow-wrap:anywhere`).
- Tablolar `table-wrap` içinde yatay kaydırılır; sayfa taşmaz.
