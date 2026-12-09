---
name: dino-design-system
description: DINO JAM arayüz kodlama kuralları ve bileşen kataloğu. Herhangi bir sayfa, bileşen, renk, font, animasyon veya Dino maskotu kodlanırken ya da değiştirilirken kullan (PixelButton, HudCard, StatusBadge, ProgressBar, Countdown, Dino, DinoGuide, CircuitFloor, PixelRain).
---

# Dino tasarım sistemi (kod)

## Tokenlar

Renkler yalnızca CSS değişkenleriyle: `var(--color-bg-night)`, `var(--color-accent-neon)` vb. (`src/styles/tokens.css`). Sabit hex yazma. Tema `<html data-theme="night|terminal|paper">`, hareket `<html data-motion="on|off">`.

## Tipografi

- `font-display` (Pixelify Sans): yalnızca hero ve bölüm başlıkları.
- `font-hud` (Silkscreen): etiket, rozet, menü, büyük harf, 12–14 px.
- `font-body` (Space Grotesk): tüm okuma metni, formlar, tablolar.
- `font-mono` (JetBrains Mono): sayaç, puan, belge no.

## Şekil

Köşe yok, 8 px chamfer (`.chamfer` sınıfı). Gölge bulanık değil: `4px 4px 0 var(--color-mascot-ink)`. Kenarlık 2 px. Odak halkası 3 px turkuaz, `:focus-visible` ile her zaman görünür. Boşluklar 4/8/16/24/32/48/64.

## Bileşenler (`src/components/ui`)

| Bileşen | Not |
| --- | --- |
| `PixelButton` | `variant="primary|secondary|danger"`, basınca 2 px iner; `href` verilirse link |
| `HudCard` | chamfer kart, `title`, isteğe bağlı `badge` |
| `StatusBadge` | tüm durumlar için tek bileşen (`status` prop) |
| `ProgressBar` | gerçek veri: `value`, `max`, `label` |
| `Countdown` | sunucu saatine göre; `target`, `serverNow` |
| `Dino` | `pose`, `size` (28/56/112/168/224) — 24×24 ızgara + 2 px çerçeve, yalnızca 28'in katları |
| `DinoGuide` | sağ alt rehber balonu, kapatılabilir |

Sahne parçaları `src/components/scene`: `SceneLayers` (PNG katmanlar, `npm run art` ile `scripts/art/build_scene.py`'den üretilir), `PixelRain`, `StarField`, `ParallaxScene`, `Splash`. Piksel sanatı elle PNG düzenleyerek değil, üretici betiği değiştirerek güncelle.

## Hareket

120–240 ms, `steps()` zamanlama. `prefers-reduced-motion` veya `data-motion="off"` olduğunda parallax, yağmur ve Dino animasyonları durur (CSS'te `.motion-safe` kuralları).

## Dino kuralları

Her sayfada en az bir kez; panellerde ekranın %10'undan büyük değil; rengi değişmez, yalnızca parıltı tema vurgusunu alır; kritik onay ve güvenlik uyarılarında şaka yapmaz.
