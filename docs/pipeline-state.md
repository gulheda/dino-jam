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
| 12 | Tutarlılık | pipeline-verify | bitti (2026-12-15) | Durum panosu; docs/er-diagram.md, docs/auth-matrix.md, docs/api.md, docs/threat-model.md, docs/surum-notlari.md |
| 13 | Canlıya alma | initial-deployment | sürüyor (2026-12-17): Render ücretsiz plan seçildi; `render.yaml` ve veritabanı dosya deposu hazır, üretim ayarlarıyla Postgres protokolünde denendi; Render panelinde Blueprint bağlantısı kullanıcıda | render.yaml, docs/deployment.md bölüm 9 |

## Durum panosu

2026-12-15 (pipeline-verify):

- **FR:** 79/79 bir FEAT'e bağlı.
  - SRS'teki 21 modülün her biri plan tablosunda.
  - Yeni modül 21 (depolama ve veri saklama) ödev maddesi 24 üzerinden FEAT-27'ye bağlı.
  - Tüm FR'ler RTM'de bir teste bağlı: AT ya da "AT dışı FR kapsamı".
- **AT:** 24/24 geçti; 24 test dosyasının hepsi var.
  - AT-02 ve AT-24 Postgres'te yeniden koşulacak.
  - Tam takım: 61 dosya / 310 test geçti; typecheck temiz; `next build` başarılı.
- **SCR:** 29/30 manifestte ve kodlandı. Her `route` gerçek bir sayfaya ya da route'a işaret ediyor.
  - Elle denetlenenler: `(kimlik)/giris`, `lobi/basvuru/duzenle`, `yoklama/oturum/[sessionId]`.
  - SCR-03 (etkinlik sayfası: kurallar, SSS, sponsorlar, eğitmenler) ayrı rota değil; içeriği SCR-01 açılış sayfasının bölümlerinde (FEAT-21 ve FEAT-24).
- **FEAT:** 28/28 bitti (FEAT-00–27).
- **Ödev uyumu:** 27 maddeden 26'sı bitti. Madde 27'nin uzak depo ve canlı HTTPS kısmı aşama 13'e kaldı.
- **Teslim listesi:**

| Madde | Durum |
| --- | --- |
| Canlı HTTPS URL | yok (aşama 13) |
| GitHub deposu | yerel depo, 57+ anlamlı commit, 1 merge, sürüm notları var; uzak depo yok (aşama 13) |
| README ve kurulum/deploy rehberi | `README.md`, `docs/deployment.md` |
| Mimari ve ER diyagramı | `docs/architecture.md`, `docs/adr/`, `docs/er-diagram.md` (bu denetimde eklendi; mimari dokümanında yalnızca FEAT-00 tabloları vardı) |
| Yetki matrisi | `docs/auth-matrix.md` (bu denetimde eklendi; mimari dokümanındaki bağlantı kırıktı) |
| API dokümantasyonu | `docs/api.md` (bu denetimde eklendi) |
| Tehdit analizi ve güvenlik raporu | `docs/threat-model.md` (bu denetimde eklendi; bağlantı kırıktı), `docs/deployment.md` bölüm 6 |
| Test raporu | `docs/test-report.md` (24 AT + NFR-PERF.1) |
| Yedekleme ve geri yükleme, bilinen sınırlılıklar | `docs/deployment.md` bölüm 5 ve 8 (sınırlılıklar bu denetimde eklendi) |
| Demo rol hesapları | `docs/deployment.md` bölüm 4 (her rol için bir hesap) |
| En az 3 örnek etkinlik | seed: başvurusu açık, kamp/yarışma, arşiv |
| Tasarım dokümanı ve superdesign dosyaları | tasarım dokümanı var; superdesign oturumu yapılmadı, ekranlar `source: code` |

Eksikler:
- canlı adres: Render panelinde Blueprint'in bağlanması (aşama 13); uzak depo `gulheda/dino-jam` hazır;
- AT-02 ve AT-24'ün Postgres'te tekrarı;
- superdesign varyant oturumu (isteğe bağlı).
