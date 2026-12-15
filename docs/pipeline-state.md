# Pipeline durumu

Son güncelleme: 2026-12-15

| Sıra | Aşama | Skill | Durum | Çıktı |
| --- | --- | --- | --- | --- |
| 1 | Gereksinimler | requirements-engineering | bitti (2026-12-08) | docs/srs.md |
| 2 | Mimari | software-architecture | bitti (2026-12-08) | docs/architecture.md, docs/adr/ |
| 3 | UX temelleri | ux-foundations + superdesign-workflow | bitti (2026-12-08), superdesign oturumu bekliyor | docs/design.md, tokens.json |
| 4 | Çapa ekranlar | ui-design (anchor) | bitti (2026-12-13): SCR-01, SCR-02, SCR-07 kodlandı; superdesign varyant oturumu bekliyor | docs/ui-anchor-screens.md, docs/design-manifest.json |
| 5 | Planlama | implementation-planning | bitti (2026-12-08) | docs/implementation-plan.md |
| 6 | İskelet | project-scaffolding | bitti (2026-12-08) | FEAT-00: Next.js + Drizzle/PGlite, tokenlar, SCR-01, CI |
| 7–11 | Özellik döngüsü | detailed-design → ui-design → feature-implementation → acceptance-verification | FEAT-01–12 bitti (2026-12-10); P1 tamam; P2 tamam: FEAT-12–19 bitti (FEAT-19 2026-12-13); P3: FEAT-20 Medya ve sosyal, FEAT-21 Sponsor, bütçe, envanter bitti (2026-12-13); FEAT-22 canlıya alma hazırlığı bitti (2026-12-13; canlı adres aşama 13'te). 2026-12-14 ödev metni denetimi (`docs/odev-uyum-denetimi.md`) yeni eksikler buldu: FEAT-23 başvuru uyumu ve FEAT-24 etkinlik bilgisi/profil ve FEAT-25 oyun kaydı ayrıntıları ve FEAT-26 medya görünürlüğü/etiketleri ve FEAT-27 belge şablonu, çalışma alanı/görev, depolama kotası ve saklama bitti (2026-12-15); ödev denetimindeki tüm maddeler kapandı | docs/features/ |
| 12 | Tutarlılık | pipeline-verify | sırada | — |
| 13 | Canlıya alma | initial-deployment | bekliyor (barındırma seçimi ve onay gerekli) | — |

## Durum panosu

2026-12-13 (elle): AT 24/24 geçti (AT-02 ve AT-24 Postgres'te tekrar edilecek) · SCR 28/30 kodlandı (01, 02, 04, 05, 06, 08, 09, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30) · FEAT 28/28 bitti (FEAT-00–27; FEAT-23–27 ödev denetiminden) · NFR-PERF.1 ölçüldü, NFR-SEC.5 CSP eklendi.
Eksikler: pipeline-verify, canlı ortam (barındırma seçimi), superdesign oturumu (çapa ekran varyantları). Git deposu yerelde (uzak depo yok).
