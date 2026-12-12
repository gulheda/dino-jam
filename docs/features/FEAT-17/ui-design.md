# FEAT-17 UI: SCR-20 Kontrol odası istatistikleri

Yüzey: Kontrol odası (organizatör/admin). Konsept B (HUD).

## Etkinlik › Raporlar

- KPI şeridi (HUD sayaç kartları):
  - başvuru / kontenjan,
  - onaylanan katılımcı,
  - ortalama devam,
  - teslim edilen oyun,
  - jüri ilerlemesi,
  - toplam hakediş (TL).
- Altı bölüm, her biri bir `HudCard`:
  1. Başvuru: duruma göre yatay çubuklar; fakülte ve sınıf dağılımı.
  2. Devam: ortalama, eşik, eşik altı sayısı, biten / toplam oturum.
  3. Teslim: takım, teslim, yayın.
  4. Jüri: gönderilen / beklenen form, ilerleme çubuğu (`ProgressBar`), sonuç durumu.
  5. Bütçe: hakediş gideri (ödenen / bekleyen), saat. Not: sponsor ve gelir FEAT-21'de gelecek.
- Çubuk renkleri yalnızca tokenlardan gelir. Her çubuğun yanında sayı yazar; renk tek başına anlam taşımaz.
- Dışa aktarma: "Excel", "CSV", "PDF" indirme bağlantıları.

## Yıllar arası (`/yonetim/raporlar`)

- Yönetilen etkinlikler için tablo: yıl, etkinlik, başvuru, onay, devam %, takım, oyun, jüri %, hakediş.
- Tabloda aynı üç dışa aktarma bağlantısı yer alır.
- Etkinlikler sayfasından "Yıllar arası raporlar" bağlantısıyla açılır.

## Durumlar

- Yükleniyor: genel `loading.tsx` (Dino koşar).
- Boş: henüz veri yoksa her bölümde "Henüz kayıt yok" yazar ve Dino etrafa bakar.
- Hata: genel `error.tsx`.
- Yetkisiz: 404.

Erişilebilirlik:
- Çubuk grafikler `<dl>` ve `aria-label` ile metin olarak okunur.
- Tablolar `scope` ile işaretlenir.
