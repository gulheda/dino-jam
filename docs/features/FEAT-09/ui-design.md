# FEAT-09 · Ekranlar

## SCR-12 Jam arenası (Oyuncu) · `/jam`
- **Tema açıklanmadıysa:**
  - Dino koşar.
  - "TEMA AÇIKLANIYOR" başlıklı büyük piksel geri sayım (Countdown).
  - Altında jam başlangıç ve bitiş tarihleri.
- **Geri sayım sıfıra inince:**
  - İstemci API'yi en çok 5 kez, 2 saniye arayla yoklar.
  - Tema gelince ekranı kaplayan "LEVEL START" katmanı açılır, tema adı tek tek harflerle belirir (hareket kapalıysa doğrudan görünür).
  - Dino zıplar.
  - Ekran okuyucu tema metnini `aria-live="assertive"` ile duyurur.
- **Tema açıklandıysa:**
  - Tema kartı.
  - "JAM BİTİŞİNE" geri sayımı. Jam başlamadıysa "JAM BAŞLANGICINA" geri sayımı.
  - Uzatmalar listelenir: "+30 dk · gerekçe".
  - Takım üssüne bağlantı.
- **Jam bittiyse:** "JAM BİTTİ" yazısı ve teslim notu (teslim FEAT-10'da).
- **Bozuk durumlar:**
  - Tarih girilmemişse: Dino etrafa bakar, "Jam takvimi henüz açıklanmadı."
  - Etkinliği yoksa: boş durum ve Panele dön.

## SCR-11 Takım üssü (ek bölümler)
- **Görev panosu:** üç sütun (Yapılacak, Yapılıyor, Bitti).
  - Her kartta başlık, atanan kişi ve "←" ile "→" düğmeleri; düğmelerin erişilebilir adında görev adı geçer. Ayrıca bir sil düğmesi.
  - Mobilde sütunlar alt alta dizilir.
  - Üstte "Görev ekle" formu: başlık ve isteğe bağlı atanan kişi.
- **Devlog:** metin alanı ve "Paylaş" düğmesi. Altında en yeni gönderi üstte; yazar ve zaman görünür.
- **Destek:** konu, açıklama ve "Talep aç".
  - Takımın talepleri durum rozetleriyle listelenir: AÇIK, YANITLANDI, KAPALI. Yanıt metni görünür.
  - "Kapat" düğmesi.
- **Jam bitince:** formlar kapanır, "Jam bitti; pano salt okunur" notu görünür.

## Kontrol odası · Jam sekmesi
- **Tema kartı:**
  - Tema kaydedildiyse "Kaydedildi · n karakter · açıklanma: tarih" yazar.
  - Yeni tema alanı ve "Temayı kaydet" düğmesi.
  - Tema açıklandıysa tema görünür, form kapanır.
- **Takvim kartı:**
  - Jam başlangıcı, bitişi ve tema açıklama zamanı (Etkinlik sekmesinde düzenlenir).
  - Uzatma formu: dakika ve gerekçe. Altında uzatma geçmişi.
- **İzleme tablosu:**
  - Sütunlar: takım, görevler (bitti / toplam, ProgressBar), devlog sayısı, açık talep sayısı, son etkinlik.
  - Takım adına tıklanınca takım alanı açılır (salt okunur).
- **Destek:** açık talep sayısı ve `/destek` bağlantısı.

## /destek (Usta / Kontrol odası)
- Açık talepler üstte, sonra yanıtlananlar.
- Her talepte takım, konu, açıklama, yanıt alanı, "Yanıtla" ve "Kapat" düğmeleri.
- Boş durum: "Açık destek talebi yok."
