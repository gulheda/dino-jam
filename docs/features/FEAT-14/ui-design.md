# FEAT-14 · Ekran tasarımı

## SCR-27 Duyurular ve e-posta şablonları (`/yonetim/etkinlikler/[id]/duyurular`) · Kontrol odası · Konsept B

- **Alt sekmeler:** Duyurular · E-posta şablonları · Hatırlatmalar (ayar kısayolu).
- **Duyuru listesi:**
  - Her satırda başlık, durum rozeti (TASLAK / PLANLI / YAYINDA), hedef rolleri, vitrin ve e-posta işaretleri, okunma bilgisi ("12/30 okudu"), düzenle ve sil.
- **Duyuru formu:**
  - Başlık ve metin alanları.
  - Hedef roller için onay kutuları; hiçbiri seçilmezse herkes.
  - "Vitrinde göster" ve "E-posta da gönder" onayları.
  - Yayın zamanı (`DateTimeField`; boşsa taslak) ve "Şimdi yayınla" düğmesi.
  - E-postası gönderilmiş duyuru kilitlidir.
- **Şablonlar:**
  - Solda şablon listesi; özelleştirilmiş olanlarda "ÖZEL" rozeti var.
  - Sağda konu ve gövde editörü; altında izinli yer tutucular ve örnek veriyle önizleme.
  - "Varsayılana dön" düğmesi.
- **Durumlar:**
  - Boş: Dino etrafa bakar, "İlk duyuruyu yaz".
  - Hata: alan hataları.
  - Başarı: "Duyuru planlandı / yayınlandı".

## HUD zili (PanelBar) ve `/bildirimler` · Oyuncu

- **Zil:** PanelBar'da piksel zil simgesi ve okunmamış sayısı rozeti.
  - Ekran okuyucu metni: "Bildirimler, 3 okunmamış".
  - Rozet 9'u aşarsa "9+" yazar.
- **`/bildirimler`:** etkinlik adına göre gruplanmış duyuru kartları.
  - Okunmamış kart neon kenarlı ve "YENİ" rozetli.
  - Her kartta "Okundu" düğmesi; listenin üstünde "Tümünü okundu say".
  - Kartı açmak (details) okundu sayar.
- **Mobil:** zil her genişlikte görünür, kartlar tek sütun.
