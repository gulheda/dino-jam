# FEAT-25 Ekranlar

**SCR-13 Oyun teslimi (`/takim/oyun`)**

- "Oyun" kartına eklenen alanlar:
  - tür ve oyun motoru (yan yana, dar ekranda alt alta);
  - kullanılan teknolojiler, oynanış talimatları;
  - kaynak kodu / GitHub ve tanıtım videosu bağlantısı;
  - "Üyelerin görevleri" grubu: her üye için bir alan.
- Yeni "Görseller ve video" kartı:
  - küçük resim ızgarası; rozette ekran görüntüsü sayısı (ör. 1/6);
  - her görselde "Kaldır" düğmesi;
  - yükleme formu: tür seçimi (kapak / ekran görüntüsü / video) ve dosya.
- Durumlar:
  - boş: "Henüz görsel yok…" yazısı;
  - oyun kaydı yoksa yükleme formu yerine "önce oyun bilgisini kaydet" uyarısı;
  - hata: alan altında, ör. "Tanıtım videosu MP4 ya da MOV olmalı.";
  - başarı: "Kapak eklendi.";
  - son tarih geçtiyse ya da oyun yayındaysa form ve "Kaldır" düğmeleri görünmez.

**SCR-14 Oyun sayfası**

- Başlık altında takım ve tür; altında geniş kapak görseli.
- Oynatıcı ve oy kutusunun ardından gelen kartlar:
  - Künye (tür, motor, teknolojiler, kaynak kodu ve video bağlantıları);
  - Nasıl oynanır;
  - Tanıtım videosu (yerleşik oynatıcı);
  - Ekran görüntüleri: 16:9 ızgara, her biri tam boyutunu yeni sekmede açar;
  - Ekip: ad ve görev.
- Boş alanların kartı hiç çizilmez.

**SCR-15 Jüri masası:** aynı ayrıntılar, puan formunun altında.

**Oyunlar listesi:** kartın üstünde kapak, takım adının yanında tür.

**Erişilebilirlik:**
- Görsellerin alt metni "Oyun adı: ekran görüntüsü 2" biçiminde.
- Videonun `aria-label`'ı var.
- Bağlantılar klavyeyle odaklanınca çerçeve rengi değişir.
