# FEAT-24 Ekranlar

**SCR-01 Açılış**

- Yeni bölüm "Nerede, kime sorulur?" (`#bilgi`):
  - konum ve iletişim kartı: e-posta `mailto` bağlantısıdır;
  - kurallar kartı: boş satırla ayrılmış paragraflar.
- Yeni bölüm "Ekip": organizatörler ve eğitmenler.
  - Her kişi bir kart: rol etiketi, ad, unvan, kısa tanıtım.
  - Listede yalnızca profilini herkese açık yapanlar var.
- Görünürlük ayarında kapatılan bölüm ve kontenjan sayacı hiç çizilmez.
- Ön izleme (`/?onizleme=<id>`):
  - açılış animasyonu çalışmaz;
  - üstte "ÖN İZLEME" şeridi ve "Editöre dön" bağlantısı görünür;
  - yetkisiz kişi 404 sayfası görür.

**SCR-04 Profil (`/profil`)**

- Alanlar: ad soyad ve telefon.
- Ekip rolü olanlara ek olarak: unvan, kısa tanıtım ve "Vitrinde ekip listesinde görün" seçeneği.
- Hatalar alan altında gösterilir. Başarı durumunda "Profilin kaydedildi." mesajı çıkar.
- Panelden "Profilimi düzenle" bağlantısıyla açılır.

**SCR-29 Yapılandırma merkezi**

- Etkinlik editörüne eklenenler:
  - konum, iletişim e-postası ve kurallar alanları;
  - Durum kartında "Vitrini ön izle ↗" bağlantısı.
- Ayarlarda yeni "Vitrin görünürlüğü" sekmesi: beş onay kutusu.

**SCR-19 Arşiv**

- Bilgi satırı: konum ve yarışma teması. Tema yalnızca açıklandıysa görünür.
- Eğitim programı (tarih ve başlık), Ekip, Sponsorlar.
- Boş olan bölüm hiç çizilmez.

**Mobil:** bütün kartlar tek sütuna iner. 390 px genişlikte taşma yok.
