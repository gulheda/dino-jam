# FEAT-11 · Arayüz tasarımı

## SCR-15 Jüri masası: `/juri`, `/juri/[gameId]` (Jüri, konsept B)

- Liste: ilerleme çubuğu "N/M oyun puanlandı"; her oyun için kart: takım, oyun, durum rozeti (PUANLANMADI / TASLAK / GÖNDERİLDİ).
- Oyun: üstte izole oynatıcı (GamePlayer), altta puan formu. Her kriter için 0–10 sayı alanı ve ağırlığı; geri bildirim alanı (takıma isimsiz gider). İki düğme: "Taslak kaydet" ve "Puanı gönder". Canlı ağırlıklı toplam gösterilir.
- Sonuçlar açıklandıysa form kilitli.
- Boş: Dino look + "Henüz kesinleşmiş oyun yok".

## SCR-26 Jüri ve kriter yönetimi: `/yonetim/etkinlikler/[id]/juri` (Kontrol odası)

- Kriterler ve eşitlik kuralı özeti; düzenlemek için Yapılandırma merkezine bağlantı.
- Eksik puan matrisi: satır jüri, sütun oyun; hücre ✓ / taslak / —. Jüri başına ilerleme.
- Ödüller: liste ve ekleme formu (ad, tür, sıra / kriter / oyun), silme.
- Takvim: sonuç açıklama zamanı, oylama bitişi.
- Önizleme: sıralama tablosu ve ödül sahipleri (yalnızca organizatör).

## SCR-16 Sonuçlar: `/sonuclar/[slug]` (Vitrin, konsept A)

- Açıklanmadan önce: Countdown "SONUÇLAR AÇIKLANIYOR" + bekleyen Dino. Hiçbir puan HTML'e girmez.
- Açıklandıktan sonra: podyum (1–3) ve kupa tutan Dino (jump pozu + piksel kupa), ödül kartları, tam sıralama tablosu (toplam, oy), halkın favorisi kartı.
- Sayaç sıfıra inince sayfa kendini yeniler.

## Oyunlar: `/oyunlar`

Yayındaki oyunların ızgarası; oylama açıksa "Halkın favorisi" bandı. SCR-14'te "Oy ver" düğmesi ya da "Oyun verdin ✓".

## Erişilebilirlik ve mobil

Podyum sırası okunur metinle de verilir ("1. sıra: …"). Puan alanları `inputMode="numeric"`. Matris yatay kaydırmalı `table-wrap`.
