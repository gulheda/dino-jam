# FEAT-12 · Arayüz tasarımı

## SCR-08 Eğitim takvimi: `/egitim` (Oyuncu ve Usta, konsept B)

- Takvim bir "görev listesi": günlere bölünmüş oturum kartları. Durum rozetleri ŞİMDİ, YAKLAŞIYOR, TAMAMLANDI ve İPTAL. Kartta saat, yer, eğitmenler, materyal ve soru sayısı, katılımcının puanı görünür.
- Sıradaki oturum vurgulu (active HudCard).
- Boş durumda Dino look ve "Takvim henüz açıklanmadı" yazısı görünür.

## SCR-08 Eğitim detayı: `/egitim/[id]`

- Başlık, zaman, yer, eğitmenler, açıklama.
- **Envanter:** materyaller piksel slot ızgarası olarak gösterilir. Her slotta tür simgesi (PDF/ZIP/IMG/PPT/↗), ad ve boyut var. Eğitmen buraya yükleme formu ve silme düğmesi görür.
- **Soru-cevap:** liste ve soru formu. Eğitmen her sorunun altında yanıt formu görür.
- **Değerlendirme:** oturum başladıktan sonra 1–5 yıldız (piksel kalp) ve yorum. Eğitmen ve organizatör yalnızca ortalamayı ve isimsiz yorumları görür.

## Organizatör: `/yonetim/etkinlikler/[id]/egitim`

- Oturum tablosu ve "Düzenle" bağlantısı. Plan formunda başlık, açıklama, başlangıç, bitiş, yer ve eğitmen çoklu seçimi var.
- Düzenle sayfası `/yonetim/etkinlikler/[id]/egitim/[sessionId]`: aynı formun yanında iptal formu (gerekçeli) bulunur. Kaydedince "N kişiye bildirim kuyruğa alındı" mesajı çıkar.

## Mobil

Kartlar tek sütun, envanter iki sütun. Formlar tek elle kullanılabilir.
