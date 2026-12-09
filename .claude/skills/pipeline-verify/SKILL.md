---
name: pipeline-verify
description: DINO JAM tutarlılık kontrolü (agentic-sdlc-kit aşama 12). Dokümanlar arası kimliklerin (FR, AT, SCR, FEAT) tutarlılığını, kapsanmayan gereksinimleri ve eksik teslim kalemlerini raporlamak için kullan.
---

# Pipeline doğrulama

## Kontroller

1. Her FR bir FEAT'e atanmış mı? (`docs/srs.md` ↔ `docs/implementation-plan.md`)
2. Her AT bir test dosyasına bağlı ve geçiyor mu? (RTM)
3. Her SCR manifestte var mı, `route` alanı gerçek bir sayfaya mı işaret ediyor? (`src/app/**/page.tsx`)
4. Teslim listesi (tasarım dokümanı "Teslim listesi") maddelerinin dosyaları mevcut mu?
5. `docs/pipeline-state.md` gerçeği yansıtıyor mu?

## Çıktı

`docs/pipeline-state.md` en altındaki "Durum panosu" bölümünü güncelle: kapsanan/toplam FR, geçen/toplam AT, kodlanan/toplam SCR ve eksikler listesi.
