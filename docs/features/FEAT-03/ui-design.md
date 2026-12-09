# FEAT-03 · UI tasarımı

Tarih: 2026-12-09 · Skill: ui-design (feature) · Kaynak: code · Yüzey: Kontrol odası (organizatör), Konsept B

## Etkinlik listesi `/yonetim/etkinlikler`
`HudCard` ızgarası: ad, yıl, `StatusBadge` (TASLAK/YAYINDA/ARŞİV), "Düzenle", "Ayarlar". Altta "Kopyala" formu (kaynak, yeni ad, slug, yıl). Boş: Dino look + "Yönettiğin etkinlik yok".

## SCR-21 Etkinlik ve tema editörü `/yonetim/etkinlikler/[id]`
Solda bölüm menüsü (yapışkan, mobilde üstte yatay kaydırılır): Genel · Durum · Aşamalar · SSS · Tema. Her bölüm ayrı form ve kendi kaydet düğmesi, başarıda `alert--ok` ("Kaydedildi").
- Durum: mevcut rozet + izinli geçiş düğmeleri; yayına almanın şartları eksikse düğme yerine liste.
- Aşamalar / SSS: satır tablosu, "Satır ekle", satır başına ↑ ↓ ✕ (erişilebilir adlarla).
- Tema: sol tarafta renk seçiciler (+ hex metin), font ve düzen seçimi; sağda canlı ön izleme kartı (mini hero: başlık, düğme, rozet, metin) yalnızca değişkenlerle boyanır. Altında kontrast göstergeleri (metin/zemin, düğme) — 4.5:1 altı kırmızı ve "Yayımla" pasif. Sürüm geçmişi: v1…vn, tarih, "Bu sürümü yeniden yayımla".
- Arşiv etkinlikte tüm formlar salt okunur + bilgi uyarısı.

## SCR-29 Yapılandırma merkezi `/yonetim/etkinlikler/[id]/ayarlar`
Sekmeler (`role="tablist"` yerine bağlantılı sekme çubuğu, `aria-current`): Seçim · Yoklama · Takım · Girdiler · Ücret · Jüri · Sertifika · Başvuru formu. Her sekmede alanlar, yardım metni ("FEAT-xx bu değeri okur") ve kaydet. Jüri: kriter satırları + canlı toplam ("Toplam 100 olmalı"). Başvuru formu: alan satırları (anahtar, etiket, tür, zorunlu, seçenekler).

Durumlar: yükleniyor (kaydet düğmesi "Kaydediliyor…"), hata (alan bazlı), başarı (alert), boş (satırsız listede "Henüz satır yok" + ekle).

## Manifest
SCR-21 → `/yonetim/etkinlikler/[id]` kodlandı; SCR-29 → `/yonetim/etkinlikler/[id]/ayarlar` kodlandı.
