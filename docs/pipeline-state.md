# Pipeline durumu

Son güncelleme: 2026-12-09

| Sıra | Aşama | Skill | Durum | Çıktı |
| --- | --- | --- | --- | --- |
| 1 | Gereksinimler | requirements-engineering | bitti (2026-12-08) | docs/srs.md |
| 2 | Mimari | software-architecture | bitti (2026-12-08) | docs/architecture.md, docs/adr/ |
| 3 | UX temelleri | ux-foundations + superdesign-workflow | bitti (2026-12-08), superdesign oturumu bekliyor | docs/design.md, tokens.json |
| 4 | Çapa ekranlar | ui-design (anchor) | kısmen: SCR-01 kodlandı, SCR-02/07 tanımlı | docs/ui-anchor-screens.md, docs/design-manifest.json |
| 5 | Planlama | implementation-planning | bitti (2026-12-08) | docs/implementation-plan.md |
| 6 | İskelet | project-scaffolding | bitti (2026-12-08) | FEAT-00: Next.js + Drizzle/PGlite, tokenlar, SCR-01, CI |
| 7–11 | Özellik döngüsü | detailed-design → ui-design → feature-implementation → acceptance-verification | FEAT-01–11 bitti (2026-12-10); P1 tamam; sırada: FEAT-12 Eğitim kampı (P2) | docs/features/ |
| 12 | Tutarlılık | pipeline-verify | sırada | — |
| 13 | Canlıya alma | initial-deployment | sırada | — |

## Durum panosu

2026-12-10 (elle): AT 23/24 geçti (AT-02 ve AT-24 Postgres'te tekrar edilecek; kalan: AT-22 FEAT-15) · SCR 19/30 kodlandı (01, 04, 05, 06, 09, 11, 12, 13, 14, 15, 16, 21, 22, 23, 24, 25, 26, 29, 30) · FEAT 12/23 bitti (FEAT-00–11).
Eksikler: superdesign oturumu (çapa ekran varyantları), canlı ortam. Git deposu yerelde (uzak depo yok).
