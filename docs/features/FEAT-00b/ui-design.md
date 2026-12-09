# FEAT-00b · SCR-01 görsel yükseltme ve ilk açılış animasyonu

Tarih: 2026-12-08 · Skill'ler: ui-design (feature), choreograph, dino-design-system

## Görsel yükseltme

- Sahne afiş referansıyla HD piksel sanat olarak yeniden üretildi: `scripts/art/build_scene.py` → `public/art/scene-{back,front,floor}.png` (`npm run art`).
- Mantıksal çözünürlük 720×330 (+72 zemin). Ölçek `--s`: masaüstü 2× (tam kat), dar/kısa ekran 1.5×, mobil 1×. `image-rendering: pixelated`.
- Detaylar: tuğla dokusu ve harç, ön/yan yüz ışığı, kornişler, kemerli pencereler, akrep-yelkovanlı saat, kaburgalı kubbe; BAÜN'de pencere ızgarası, silindir kule gölgesi, ay-yıldızlı bayrak, giriş ve merdiven, teraslı çimen; Teknokent'te cam yansımaları, pembe-bej çerçeve, 5×7 piksel yazılı tabela; çok tonlu ağaçlar ve çamlar; devre zemini ve orta neon kapı.
- Dino 24×24 ızgaraya taşındı: gri gölge, parlak kenar, lacivert kontür, turkuaz dış halka (`--color-accent-glow`). Boyutlar 28/56/112/168/224 (28'in katları).
- Mobilde kadraj sola kaydırılır (Saat Kulesi + BAÜN görünür).

## İlk açılış (splash) — koreografi

Ana sayfa (`/`) her tam yüklemede oynar (kullanıcı isteği, 2026-12-08); hareket kapalıysa oynamaz. `<html data-intro="play">` ilk boyamadan önce satır içi betikle konur. Tıklama veya herhangi bir tuş anında sahneyi son hâline getirir.

| Öğe | Rol | Başlangıç | Süre | Hareket | İlişki |
| --- | --- | --- | --- | --- | --- |
| Boot paneli (başlık, yükleme çubuğu, koşan Dino) | Lead | 0 | 900 ms | çubuk steps(12) dolar | Dino çubuğun ucunda (carry) |
| Piksel karolar (12×8) | Lead (geçiş) | 950 ms | 140 ms / karo, ≤450 ms gecikme | merkezden dışa erime | Boot paneli aynı anda söner (120 ms) |
| Piksel yağmur | Decoration | 950 ms | 500 ms | yalnızca opaklık | Erimeyle birlikte |
| BAÜN + Saat Kulesi | Support | 1000 ms | 640 ms | 28 px yükselme | — |
| Teknokent + ağaçlar | Support | 1110 ms | 560 ms | 18 px yükselme | Arka katmanla örtüşür |
| Devre zemini | Decoration | 1150 ms | 360 ms | steps(4) titreyerek yanma | — |
| Dino | Lead (final) | 1300 ms | 620 ms | düşüş (ease-in) + çökme | — |
| Zemin parlaması | Decoration | ~1760 ms | 220 ms | parlaklık darbesi | Dino'nun yere değdiği an |

Hareket etmeyenler: üst menü (hemen tıklanabilir), gökyüzü, logo bandı (ekran altında), rehber balonu (dekoratif, sonradan fark edilir).

Hissetme kontrolü: karo erimesinin "dalga" gibi okunduğu 950–1400 ms aralığı ve Dino'nun yere değdiği an zemin parlamasıyla aynı karede mi, kayıtta kare kare izlenmeli.

## Doğrulama (2026-12-08)

İlk ziyaret `play` → 2 sn sonra `done`; ikinci ziyaret oynamaz; hareket kapalıyken oynamaz; tuşla atlama `done`. Masaüstü 1440×900 ve mobil 390×844 ekran görüntüleri kontrol edildi.

## Revizyon 2026-12-08

- Işık dalgaları ve veri kuleleri (aura katmanı) kullanıcı isteğiyle kaldırıldı.
- Bölüm başlıkları büyük harf (piksel fontun küçük harfleri okunaksızdı); "Kamptan jama" → "Kamptan jam’e".
- Tema/hareket düğmeleri HUD fontuna alındı. Bölümlere `scroll-margin-top` eklendi.
- Doğrulama: her yüklemede `play` → `done`; hareket kapalıyken oynamaz; tuşla atlanır.

## Revizyon 2 — süre uzatıldı (kullanıcı: "çok kısa")

Toplam ~4.7 sn. Boot 0–2400 ms: başlık steps(4) girer, çubuk 400–2350 ms'de steps(20) dolar, durum satırları 500 ms arayla değişir (KAMPÜS YÜKLENİYOR → SAAT KULESİ KURULUYOR → TEKNOKENT IŞIKLARI YANIYOR → DİNO HAZIRLANIYOR). Erime 2450 ms'de başlar (karo 220 ms, gecikme ≤670 ms). Arka katman 2500 ms (40 px, 950 ms), ön katman 2700 ms (28 px, 850 ms), zemin 2850 ms (steps(6)), Dino 3300 ms'de düşer (820 ms, ezilme + küçük sekme), iniş anında (~3900 ms) zemin parlar. Atlama (tık/tuş) davranışı aynı.

## Hata düzeltmesi — splash geliştirme modunda anında kapanıyordu

Neden: `useEffect` temizleyicisi `finish()` çağırıyordu; React Strict Mode (dev) efekti kur-sök-kur yaptığı için ilk söküm `data-intro="done"` yazıp animasyonu bitiriyordu. Düzeltme: temizleyici yalnızca dinleyicileri kaldırır; bitiş `dino-drop` animasyonunun `animationend` olayına bağlandı (yedek zamanlayıcı TOTAL_MS + 2 sn). Durum satırlarının çakışması (`fill-mode: both` geri dolgusu) `forwards` ile giderildi. `next dev` (localhost:3000) üzerinde kare kare doğrulandı.
