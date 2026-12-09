---
name: ux-foundations
description: DINO JAM UX temelleri (agentic-sdlc-kit aşama 3). Tasarım sistemi kurmak, tokens.json ve docs/design.md üretmek veya güncellemek, renk/tipografi/aralık kararlarını değiştirmek için kullan. "Referans görselden çıkar" modu: afiş ve tasarım dokümanı girdidir.
---

# UX temelleri

## Mod: referans görselden çıkar

Girdi: afiş (Dino, Saat Kulesi, BAÜN binası, Teknokent, dijital yağmur, devre zemini) ve tasarım dokümanının "Tasarım sistemi" bölümü.

## Çıktılar

1. `tokens.json` — W3C DTCG biçimi (`$value`, `$type`). Gruplar: `color`, `font`, `space`, `shape`, `motion`. Tema varyantları `theme.night`, `theme.terminal`, `theme.paper` altında yalnızca renk tokenlarını ezer.
2. `src/styles/tokens.css` — `node scripts/build-tokens.mjs` ile `tokens.json`'dan üretilir; elle düzenlenmez.
3. `docs/design.md` — tokenların anlamı, kontrast tablosu, bileşen listesi, Dino kullanım kuralları özeti.

## Kontroller

- Metin/zemin çiftleri WCAG AA (4.5:1). Neon ve turkuaz açık temada metin olamaz; `-strong` tonları kullanılır.
- Etkinlik teması yalnızca token değiştirir, bileşen değiştirmez.
- Ekran tasarımına geçmeden önce superdesign'da tasarım sistemi kurulacaksa `superdesign-workflow` skill'ine bak.
