# FEAT-06 · Ekranlar

## SCR-09a QR göster (Usta ve Kontrol odası)
Route: `/yoklama/oturum/[id]`. Konsept B. Projektöre yansıtmaya uygun.

**Bölgeler:**
- Oturum başlığı ve saati.
- Büyük QR kodu (SVG, beyaz zemin, piksel kenar).
- Kodun altında kalan süreyi gösteren "can barı". Süre azaldıkça çubuk kısalır, son 5 saniyede tuğla rengine döner.
- "Yoklamayı başlat" / "Durdur" düğmesi. Durdurulunca yeni kod üretilmez.
- Sayaç: gelen / toplam katılımcı.

**Yoklama listesi:**
- Satır başına: ad, durum rozeti ve yöntem (QR ya da manuel).
- Hızlı düğmeler: Geldi, Geç, Mazeretli, Gelmedi.
- Değişiklik olmuşsa "geçmiş (n)" bilgisi.

**Dört durum:**
- Yükleniyor: kod alınırken Dino koşar.
- Boş: katılımcı yoksa Dino etrafa bakar ve "Kabul sekmesinden onay bekleyen katılımcılar burada görünür" der.
- Hata: Alert ve "Yeniden dene" düğmesi.
- Başarı: işaretlenen satır güncellenir, `aria-live` bölgesi duyurur.

**Erişilebilirlik:** QR görselinin alternatif metni "Yoklama QR kodu, N saniye geçerli". Kod her 30 saniyede bir değiştiği için ekran okuyucuya her değişimde duyurulmaz.

**Hareket tercihi:** "hareket kapalı" seçiliyse çubuk animasyonsuz, adım adım azalır.

## SCR-09b QR okut (Oyuncu)
Route: `/yoklama?k=`. Mobil öncelikli, tek elle kullanılabilir.

**Akış:**
- Telefonun kamerası QR'ı okutup bağlantıyı açar.
- Oturum yoksa giriş sayfası açılır, girişten sonra bu sayfaya dönülür.
- Sayfa yüklenince kod otomatik gönderilir.

**Durumlar:**
- Başarı: Dino zıplar. "Yoklaman alındı: {oturum}" yazar; durum `GEÇ` ise bu da belirtilir.
- Kodun süresi dolduysa: Dino baş kaşır. "QR kodunun süresi doldu; ekrandaki güncel kodu yeniden okut."
- Yoklama zaten verildiyse: "Bu oturum için yoklaman zaten alınmış."
- Kişi katılımcı değilse: "Bu etkinliğin katılımcısı değilsin."

## Yönetim · Yoklama sekmesi
Route: `/yonetim/etkinlikler/[id]/yoklama`.

**Oturumlar:**
- Liste satır başına: başlık, zaman, eğitmen, yoklama sayısı.
- Eylemler: "QR / liste" ve "Sil". Yoklaması olan oturumda "Sil" devre dışı.
- Yeni oturum formu: başlık, başlangıç, bitiş, yer, eğitmen e-postası.

**Devam oranı tablosu:**
- Sütunlar: ad, katılınan / sayılan oturum, oran.
- Eşiğin altındaki katılımcıya "UYARI" rozeti konur ve bu satırlar üstte listelenir.

## Panel kartları
- **Eğitmen:** "Oturumlarım". Bugün ve yaklaşan oturumlar, her biri için "QR göster" bağlantısı.
- **Katılımcı:** "Devamım" kartında ProgressBar ile oran ve eşik çizgisi. Eşiğin altındaysa uyarı Alert'i gösterilir.
