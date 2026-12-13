# FEAT-20 ekran tasarımı

## SCR-17 Medya duvarı: `/medya`

- Yüzey: Vitrin + Oyuncu. Konsept B.
- Bölgeler:
  - başlık ve "Canlı duvar" düğmesi;
  - paylaş kartı (`HudCard`);
  - albüm ve etiket çipleri;
  - kare ızgarası. Video karesinde ▶ rozeti görünür. Kendi bekleyen ya da reddedilen paylaşımda durum rozeti görünür.
- Paylaş kartı alanları:
  - dosya (`FileField`);
  - açıklama;
  - albüm (önceki albümler `datalist` ile önerilir);
  - etiketler.
- Durumlar:
  - yükleniyor: "Yükleniyor…" düğmesi;
  - boş: Dino etrafa bakar, "İlk kareyi paylaşan sen ol";
  - hata: alan hatası, dosya alanının altında;
  - başarı: "Paylaşım alındı. Organizatör onaylayınca…".
- Giriş yapmamış kullanıcı paylaşım formu yerine bilgi uyarısı görür ve giriş bağlantısı alır.
- Kişi bilgisi: duvarda yükleyenin adı yoktur.

## Paylaşım ayrıntısı: `/medya/[id]`

- Sol: büyük kare ya da video oynatıcı.
- Sağ:
  - paylaşım kartı: tarih, albüm, etiketler, beğen düğmesi, kaldır düğmesi (yükleyen ve moderatör);
  - yorumlar: kısaltılmış ad ("Ayşe K."), yorum formu, gizle düğmesi;
  - açılır şikâyet formu.
- Anonim ziyaretçi yorumları görmez; "Giriş yap, yorumları gör" yazısı çıkar.
- Bekleyen ya da reddedilen paylaşım yalnızca yükleyene görünür. Üstte bilgi uyarısı ve varsa gerekçe yer alır.

## Canlı duvar: `/medya/canli`

- Arcade ekranı. Yansıtıcı için tam ekran ve koyu zemin.
- Üst şerit: yanıp sönen "● CANLI", başlık, sayaç ("4 KARE", yeni kare geldikçe "+n YENİ") ve "Çık" bağlantısı.
- Ortada neon çerçevede büyük kare: açıklama, etiketler ve beğeni.
- Sağda "SIRADAKİ" 3 küçük kare. Mobilde gizlenir.
- 6 saniyede bir sıradaki kareye geçer. 20 saniyede bir yeni onaylananları çeker.
- Hareket kapalıysa geçiş animasyonu ve yanıp sönme yoktur.
- Bağlantı koparsa altta "Bağlantı koptu; son kareler gösteriliyor" yazısı çıkar.
- Boş durum: büyük Dino ve "Telefonundan /medya adresine gir, paylaş!".

## Moderasyon: `/yonetim/etkinlikler/[id]/medya` (Kontrol odası)

- Sayaç kartları: Bekleyen, Duvarda, Şikâyetli, Reddedilen / gizli.
- "Şikâyet edilenler" listesi: şikâyet sayısı ve gerekçeleri, "Şikâyeti kapat, duvarda kalsın" ve "Gizle" düğmeleri.
- "Onay bekleyenler" listesi: "Onayla" ve "Reddet" düğmeleri. Reddetme ve gizlemede gerekçe zorunludur.
- "Son kararlar" listesi: "Kararı değiştir" açılır kutusu.
- Yükleyen kısaltılmış adla görünür. Boyut KB ya da MB olarak yazılır.

## Harita ve arşiv

- Haritadaki Park kapısı açıldı. Kartta "n paylaşım duvarda" yazar; bağlantılar Medya duvarı ve Canlı duvar.
- Arşiv sayfasında "Kamptan kareler" bölümü yer alır: onaylı kareler ve o yılın medya duvarına bağlantı.
