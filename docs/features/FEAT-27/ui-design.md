# FEAT-27 Ekranlar

**SCR-29 Kontrol odası › Operasyon (yeni sekme, Bütçe'den sonra)**
- **Çalışma alanları:**
  - her alan bir kart: ad, kapasite, not, doluluk çubuğu ve yerleşen takımlar;
  - ekleme formu;
  - "Boş takımları yerleştir" düğmesi.
- **Takım yerleri:** her takım için alan seçimi. Kapasite doluysa hata mesajı aynı satırda görünür.
- **Görevler:**
  - liste: başlık, durum rozeti, atanan kişi, son tarih, not;
  - durum düğmeleri ve silme;
  - ekleme formu: başlık, not, atanacak kişi (yalnızca ekip), son tarih.
- **Depolama:**
  - transkript, medya ve oyun toplamları;
  - takım başına kota çubuğu (ProgressBar).
- **Politika kartı:** geçerli kota ve saklama süreleri, `/veri-politikasi` bağlantısı.
- **Boş durum:** Dino etrafa bakar ve ilk eylemi söyler.
- **Arşivlenmiş etkinlik:** formlar gösterilmez.

**Etkinlik ayarları**
- "Sertifika" sekmesi:
  - tür başına şablon alanı: başlık ve metin;
  - yer tutucu yardımı;
  - "Ön izle ↗" bağlantısı yeni sekmede PDF açar.
- Yeni "Depolama" sekmesi: dört sayı alanı.

**Panel:** organizatör, eğitmen ve jüri rollerinde "Görevlerim" kartı; durum düğmeleri doğrudan buradan çalışır.

**Takım üssü:** başlığın altında "Çalışma alanı: Lab 1 · not" ya da "henüz atanmadı".

**/veri-politikasi:** herkese açık sayfa; hangi verinin ne kadar saklandığını ve ne zaman silindiğini anlatır.

**Mobil:** kartlar tek sütuna iner; 390 px genişlikte taşma yok.
