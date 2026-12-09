# FEAT-08 · Ekranlar

## SCR-25 Takım oluşturucu (Kontrol odası)
Route: `/yonetim/etkinlikler/[id]/takimlar`, sekme adı "Takımlar".

**Takım yoksa:**
- **Kural kartı:** en az ve en çok kişi, takım başına tasarımcı sayısı, Ayarlar'a bağlantı.
- **Beceri dağılımı:** dört rozet, sayılarıyla. Becerisi belirtilmemiş kişi varsa uyarı gösterilir.
- **Ön izleme:** takım kartları; üyeler beceri rozetleriyle "kart dağıtma" animasyonu ile belirir (hareket kapalıysa animasyon yok).
- **Düğmeler:**
  - "Yeniden oluştur" (ikincil), yeni tohum verir.
  - "Onayla ve takımları kaydet" (birincil).
- **Kural karşılanmıyorsa:** Dino başını kaşır. Hata Alert'inde nedeni yazar, örneğin "3 takım için en az 3 tasarımcı gerekir; 1 var". Kaydet düğmesi görünmez.

**Takımlar varsa:**
- **Takım kartları:**
  - Kart başlığı: ad ve kişi sayısı.
  - Her üye için açılır bir "Taşı" bölümü: hedef takım seçimi (ya da "Takımdan çıkar"), gerekçe ve Kaydet.
- **Takımsız katılımcılar:** aynı "Taşı" bölümüyle.
- **Geçmiş:** zaman, kim, kişi, eski → yeni takım, gerekçe.
- **Takımları sıfırla:** gerekçe ve onay kutusu ister; tehlike düğmesidir.

**Klavye ve erişilebilirlik:** `details` ve `summary` ile açılır bölümler. Her eylem metni kişi adını içerir.

## SCR-11 Takım üssü (Oyuncu)
Route: `/takim`.
- **Takım varsa:** takım adı, üyeler ve rolleri. "Görevler, devlog ve destek jam başlayınca açılır" notu.
- **Takım yoksa:** Dino etrafa bakar. "Henüz takımın yok. Takımlar açıklanınca burada belirecek."

## Panel
- **Katılımcı için "Jam rolün":** seçim kutusu ve Kaydet. Seçenekler: Yazılım, Oyun tasarımı, Görsel sanat, Ses ve müzik.
- **Katılımcı için "Takımım":** takım adı ve takım üssü bağlantısı; takım yoksa bekleme notu.
