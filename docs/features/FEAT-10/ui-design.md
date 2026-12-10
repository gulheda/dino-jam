# FEAT-10 · Arayüz tasarımı

## SCR-13 Oyun teslimi ve sürüm geçmişi — `/takim/oyun` (Oyuncu, konsept B)

- Üst: HudCard "OYUN KAYDI": başlık/açıklama formu, durum rozeti (TASLAK / KESİNLEŞTİ / YAYINDA), son tarih Countdown'u.
- **SAVE GAME slotları**: sürümler kartuş kartları olarak dizilir (`SLOT 01`, `SLOT 02`…): tür, boyut, not, kaydeden, saat; "Oyna" (önizleme) ve "Bunu kesinleştir". Kesinleşen slotta parlayan çerçeve + "FINAL".
- "YENİ SLOT" kartı: dosya (.html/.zip) veya https bağlantısı + sürüm notu; düğme metni "SAVE GAME".
- Son tarih geçtiyse: formlar yerine `Alert` "Jam bitti; teslim kilitlendi." (AT-13), slotlar salt okunur.
- Durumlar: boş (Dino look + "İlk slotunu kaydet"), hata (Alert + alan hataları), başarı ("SLOT 0N kaydedildi").

## SCR-14 Oyun sayfası — `/oyunlar/[id]` (Vitrin, konsept B)

- Başlık, takım, etkinlik, açıklama; oynatıcı çerçevesi (16:9, koyu zemin, köşe chamfer), "Tam ekran" düğmesi.
- Oynatıcı tıklayınca yüklenir ("▶ OYNA" kapağı): oyun kodu sayfa açılır açılmaz çalışmaz.
- `link` türünde oynatıcı yerine "Oyunu aç ↗" bağlantısı (`rel="noopener noreferrer"`).
- Yayınlanmamışsa üstte rozet "ÖNİZLEME · yayında değil".
- Ekran okuyucu: iframe `title="<oyun adı> oyunu"`; oynatıcının izole olduğu kısa notla belirtilir.

## Organizatör — `/yonetim/etkinlikler/[id]/oyunlar` (Kontrol odası)

Tablo: takım, oyun, durum, sürüm sayısı, kesin sürüm; "Yayınla" / "Yayından kaldır".

## Panel

Takım üyesine "Oyun kaydı" kartı (durum + slot sayısı).

## Mobil

Slotlar tek sütun; oynatıcı genişliğe oturur; yükleme formu tek elle.
