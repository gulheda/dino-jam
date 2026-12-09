---
name: sdlc-orchestrator
description: DINO JAM yazılım yaşam döngüsünün yöneticisi (agentic-sdlc-kit). "Sıradaki adım ne", "projeye devam et", "özellik geliştir", "FEAT-xx'i yap" denildiğinde veya bir oturum başında kullan. Hangi aşamada olunduğunu docs/pipeline-state.md'den okur ve doğru aşama skill'ine yönlendirir.
---

# SDLC Orkestratörü

Tek doğruluk kaynağı: `docs/pipeline-state.md`. Her oturumun başında oku, her aşama bitince güncelle.

## Aşama haritası

| Sıra | Aşama | Skill | Çıktı |
| --- | --- | --- | --- |
| 1 | Gereksinimler | `requirements-engineering` | `docs/srs.md`, RTM |
| 2 | Mimari | `software-architecture` | `docs/architecture.md`, `docs/adr/` |
| 3 | UX temelleri | `ux-foundations` + `superdesign-workflow` | `docs/design.md`, `tokens.json` |
| 4 | Çapa ekranlar | `ui-design` (anchor) | `docs/design-manifest.json` |
| 5 | Planlama | `implementation-planning` | `docs/implementation-plan.md` |
| 6 | İskelet | `project-scaffolding` | çalışan depo, CI |
| 7–11 | Özellik döngüsü | aşağıda | kod + test |
| 12 | Tutarlılık | `pipeline-verify` | durum panosu |
| 13 | Canlıya alma | `initial-deployment` | canlı URL |

## Özellik döngüsü (her FEAT için sırayla)

1. `detailed-design` → `docs/features/FEAT-xx/technical-design.md` + `tasks.md`
2. `ui-design` (özellik modu) → `docs/features/FEAT-xx/ui-design.md`, manifest güncellemesi
3. `feature-implementation` → kod + ilgili AT testleri, görev başına commit
4. `acceptance-verification` → AT'lerin gerçekten geçtiğini bağımsız denetle, RTM'ye yaz

## Kurallar

- Hiçbir aşama atlanmaz ama her biri hafif tutulur (bkz. tasarım dokümanı "kısa süre kuralı").
- Sıra P1 → P2 → P3 (`docs/implementation-plan.md`).
- Bir aşama bitince `docs/pipeline-state.md` içindeki tabloda durumu `bitti`, sonraki adımı `sırada` yap ve tarih yaz.
- Kullanıcı belirli bir aşama isterse doğrudan o skill'e git; önceki aşamanın çıktısı yoksa bunu söyle ve en hafif hâlini üret.
