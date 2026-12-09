# DINO JAM — Tasarım Sistemi (design.md)

Kaynak: afiş (lacivert gökyüzü, turkuaz/neon dijital yağmur, Saat Kulesi, BAÜN binası, Teknokent, devre zemini) ve tasarım dokümanı. Token kaynağı `tokens.json` (W3C DTCG); `npm run tokens` ile `src/styles/tokens.css` üretilir.

## Renk

| Token (CSS) | Değer | Afişteki kaynak | Kullanım |
| --- | --- | --- | --- |
| `--color-bg-night` | #0B1A3A | gökyüzü üstü | sayfa zemini |
| `--color-bg-sky` | #163A73 | gökyüzü orta | hero gradyanı |
| `--color-bg-surface` | #102650 | — | kart zemini |
| `--color-accent-cyan` | #2FD4E6 | dijital yağmur, devre | bağlantı, odak, ikincil |
| `--color-accent-neon` | #8CFF3F | neon kodlar | birincil eylem, aktif, başarı |
| `--color-accent-glow` | etkinliğe göre | — | Dino parıltısı, etkinlik vurgusu |
| `--color-mascot-white` / `-ink` / `-shade` | #F4F7FB / #0A1630 / #C9D3E3 | Dino | maskot, başlık, kontür, piksel gölge |
| `--color-brick` (`-dark`, `-light`) | #B8683A | Saat Kulesi | uyarı rozeti |
| `--color-dome` | #3E7FB8 | kule kubbesi | sahne |
| `--color-concrete` (`-dark`) | #C7CED8 | BAÜN binası | sahne |
| `--color-tower-dark`, `--color-beige` | #2A2F3D, #D9C3A5 | Teknokent | sahne |
| `--color-maroon` (`-light`) | #8C2F3A | — | hata, kritik işlem |
| `--color-grass` (`-light`), `--color-leaf-dark`, `--color-pine` | | ağaçlar | onay, sahne |
| `--color-flag` | #D7263D | bayrak | yalnızca sahne |

Temalar: `night` (varsayılan, Gece Mavisi), `terminal` (Terminal Yeşili), `paper` (Kâğıt, açık). Etkinlik teması yalnızca `--color-accent-glow` gibi tokenları ezer (ADR-0004).

## Kontrast (WCAG AA, ölçülmüş)

| Metin | Zemin | Oran |
| --- | --- | --- |
| text #F4F7FB | bg-night | 16.0:1 |
| text | bg-surface | 13.8:1 |
| text-muted #A9B8D3 | bg-surface | 7.4:1 |
| accent-neon | bg-night | 13.5:1 |
| accent-cyan | bg-surface | 8.3:1 |
| mascot-ink | accent-neon (birincil düğme) | 14.1:1 |
| text | maroon (tehlike düğmesi) | 7.6:1 |
| brick-light / maroon-light / grass-light | bg-surface | rozet metni, ≥ 4.5:1 |
| paper: cyan-strong / neon-strong | paper | 5.3:1 / 5.8:1 |

Ret edilen çift: mascot-ink on brick (4.3:1). Rozetler bu yüzden dolgu değil kontür + açık ton metin kullanır.

## Tipografi

| Rol | CSS | Font | Kural |
| --- | --- | --- | --- |
| display | `--font-display` | Pixelify Sans | yalnızca hero ve bölüm başlığı, 40–72 px |
| hud | `--font-hud` | Silkscreen | etiket/rozet/menü, büyük harf, 12–14 px |
| body | `--font-body` | Space Grotesk | tüm okuma metni, 16 px taban |
| mono | `--font-mono` | JetBrains Mono | sayaç, puan, belge no |

Fontlar `@fontsource` ile yerel paketlenir (latin-ext alt kümesi: ğ, ş, ı, İ, ç, ö, ü).

## Şekil, aralık, hareket

- Aralık: 4/8/16/24/32/48/64 (`--space-1…7`). 1200 px içerik genişliği.
- Chamfer 8 px (`clip-path`), 2 px kenarlık, 3 px turkuaz odak halkası, `4px 4px 0` piksel gölge.
- Süre 120/180/240 ms, `steps()` zamanlama. `data-motion="off"` veya `prefers-reduced-motion` tüm sahne animasyonunu durdurur.

## Bileşenler

`PixelButton`, `HudCard`, `StatusBadge`, `ProgressBar`, `Countdown`, `Dino`, `DinoGuide`, `Preferences` (`src/components/ui`); `ParallaxScene`, `SceneLayers`, `PixelRain`, `StarField`, `Splash` (`src/components/scene`). Sahne sanatı: `scripts/art/build_scene.py` → `public/art/`. Kodlama kuralları: `.claude/skills/dino-design-system`.

## Dino

Piksel ızgarasından üretilen SVG (`Dino.tsx`), kontür otomatik. Pozlar: idle (göz kırpma), run, jump, look, scratch. Afişteki beyaz gövde + lacivert kontür + turkuaz parıltı korunur; siluet bize özgüdür (bir tarayıcı oyununun dinozoru kopyalanmaz). 24×24 ızgara + kontür ve turkuaz dış halka; boyutlar 28/56/112/168/224.
