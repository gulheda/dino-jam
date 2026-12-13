# Pipeline durumu

Son güncelleme: 2026-12-13

| Sıra | Aşama | Skill | Durum | Çıktı |
| --- | --- | --- | --- | --- |
| 1 | Gereksinimler | requirements-engineering | bitti (2026-12-08) | docs/srs.md |
| 2 | Mimari | software-architecture | bitti (2026-12-08) | docs/architecture.md, docs/adr/ |
| 3 | UX temelleri | ux-foundations + superdesign-workflow | bitti (2026-12-08), superdesign oturumu bekliyor | docs/design.md, tokens.json |
| 4 | Çapa ekranlar | ui-design (anchor) | bitti (2026-12-13): SCR-01, SCR-02, SCR-07 kodlandı; superdesign varyant oturumu bekliyor | docs/ui-anchor-screens.md, docs/design-manifest.json |
| 5 | Planlama | implementation-planning | bitti (2026-12-08) | docs/implementation-plan.md |
| 6 | İskelet | project-scaffolding | bitti (2026-12-08) | FEAT-00: Next.js + Drizzle/PGlite, tokenlar, SCR-01, CI |
| 7–11 | Özellik döngüsü | detailed-design → ui-design → feature-implementation → acceptance-verification | FEAT-01–12 bitti (2026-12-10); P1 tamam; P2 tamam: FEAT-12–19 bitti (FEAT-19 2026-12-13); P3: FEAT-20 Medya ve sosyal, FEAT-21 Sponsor, bütçe, envanter bitti (2026-12-13); sırada: FEAT-22 Canlıya alma hazırlığı | docs/features/ |
| 12 | Tutarlılık | pipeline-verify | sırada | — |
| 13 | Canlıya alma | initial-deployment | sırada | — |

## Durum panosu

2026-12-13 (elle): AT 24/24 geçti (AT-02 ve AT-24 Postgres'te tekrar edilecek) · SCR 26/30 kodlandı (01, 02, 04, 05, 06, 08, 09, 10, 11, 12, 13, 14, 15, 16, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 29, 30) · FEAT 20/23 bitti (FEAT-00–19).
Eksikler: superdesign oturumu (çapa ekran varyantları), canlı ortam. Git deposu yerelde (uzak depo yok).
