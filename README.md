# DINO JAM

Balıkesir Üniversitesi oyun geliştirme kampı ve Game Jam yönetim platformu.

## Hızlı başlangıç

```bash
npm install
npm run dev        # http://localhost:3000 — DATABASE_URL yoksa .data/pglite + örnek veri
npm test           # kabul ve birim testleri (bellek içi Postgres)
npm run typecheck
```

Canlı/CI için `.env.example`'daki `DATABASE_URL` ile PostgreSQL kullanılır. Kurulum, ortam değişkenleri, demo hesaplar, yedek/geri yükleme ve güvenlik: `docs/deployment.md`.

```bash
npm run db:demo -- --yes   # örnek etkinlikler + her rol için demo hesap (parola: Dino2027demo)
npm run backup             # yedek (backups/<zaman>/)
npm run restore -- backups/<zaman>
npm run load-test -- http://localhost:3000 100
```

## Dokümanlar

- Tasarım ve proje dokümanı: `dino-jam-tasarim-dokumani.md`
- Süreç durumu: `docs/pipeline-state.md`
- SRS ve RTM: `docs/srs.md` · Mimari ve ADR'ler: `docs/architecture.md`, `docs/adr/`
- ER diyagramı: `docs/er-diagram.md` · Yetki matrisi: `docs/auth-matrix.md` · API: `docs/api.md` · Tehdit modeli ve güvenlik: `docs/threat-model.md`
- Canlıya alma, yedekleme ve bilinen sınırlılıklar: `docs/deployment.md` · Sürüm notları: `docs/surum-notlari.md` · Ödev uyumu: `docs/odev-uyum-denetimi.md`
- Tasarım sistemi: `docs/design.md`, `tokens.json` · Plan: `docs/implementation-plan.md` · Test raporu: `docs/test-report.md`
- Geliştirme skill'leri (agentic-sdlc-kit + superdesign + Dino tasarım sistemi): `.claude/skills/`
