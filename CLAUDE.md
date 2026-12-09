# DINO JAM

Balıkesir Üniversitesi oyun geliştirme kampı ve Game Jam yönetim platformu. Ana kaynak: `dino-jam-tasarim-dokumani.md`.

- Süreç: `.claude/skills/` altındaki agentic-sdlc-kit skill'leri. Oturum başında `sdlc-orchestrator` ile `docs/pipeline-state.md` oku.
- UI yazarken `dino-design-system` skill'ine uy; sabit hex yok, tokenlar `tokens.json` → `npm run tokens`.
- Katmanlar: `src/app` (sunum) → `src/server/services` (iş kuralı + `can()`) → `src/server/db` (Drizzle). Sayfalar DB'ye doğrudan erişmez.
- Veritabanı: `DATABASE_URL` varsa Postgres, yoksa PGlite (`.data/pglite`). Testler bellek içi PGlite.
- Testler: `tests/acceptance/AT-xx-*.test.ts`, kabul testi numaraları tasarım dokümanındakiyle aynı.
- Dil: arayüz ve dokümanlar Türkçe; kod tanımlayıcıları İngilizce.
- Kontrol: `npm run typecheck && npm test` geçmeden iş bitmiş sayılmaz.
