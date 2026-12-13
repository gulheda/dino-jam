# FEAT-22 Canlıya alma hazırlığı: teknik tasarım

## 1. Kapsam

- Ödev maddesi 27: canlıya alma, demo hesaplar, güvenlik taraması ve performans.
- İlgili NFR'ler: NFR-SEC.5 (CSP, güvenlik başlıkları), NFR-OPS.1 (CI), NFR-OPS.2 (yedek/geri yükleme, demo hesaplar, 3 örnek etkinlik), NFR-PERF.1.
- Barındırmaya çıkış (canlı adres) bu özelliğin dışında. Bu dış ve geri alınması zor bir adım; "initial-deployment" aşamasında kullanıcının seçtiği platformla yapılır.

## 2. Güvenlik

- `src/proxy.ts` her sayfa isteğinde nonce üretir. `src/lib/csp.ts` politikayı kurar:
  - `script-src 'self' 'nonce-…' 'strict-dynamic'`;
  - `style-src 'self' 'unsafe-inline'`: tema değişkenleri ve çubuk genişlikleri satır içi `style` özniteliği olduğu için;
  - `frame-src 'self' PLAY_ORIGIN`;
  - `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`;
  - HTTPS'te `upgrade-insecure-requests`.
- Kök layout'taki tercih betiği nonce taşır. Bu yüzden tüm sayfalar dinamik işlenir.
- `/api` ve `/oyna` proxy dışındadır; kendi CSP'lerini verirler.
- `next.config.ts`:
  - `poweredByHeader: false`;
  - `Cross-Origin-Opener-Policy: same-origin`;
  - `APP_ORIGIN` https ise HSTS.
- Tarama:
  - `npm audit --omit=dev` CI'da moderate eşiğiyle;
  - depoda sır taraması (elle, `git grep`).

## 3. Operasyon

- `GET /api/health`: veritabanı yoklaması; ayrıntı vermez.
- `src/server/ops/backup.ts`: PGlite `dumpDataDir("gzip")` / `loadDataDir`. Geri yükleme dolu klasörün üzerine yazmaz.
- Betikler:
  - `scripts/backup.ts`: Postgres'te `pg_dump`; dosya deposu için tar ve izin 600;
  - `scripts/restore.ts`;
  - `scripts/seed-demo.ts`: `--yes` ister; üretimde `ALLOW_DEMO=1` ister;
  - `scripts/load-test.mjs`.
- CI'a üretim derlemesi ve iki kademeli `npm audit` eklendi.

## 4. Performans

- `tests/perf/NFR-PERF-1-concurrent-applications.test.ts`: 100 eş zamanlı `submitApplication`.
  - Hata oranı < %1 olmalı.
  - Her başarılı gönderim tam olarak bir başvuru satırı, bir dosya ve bir e-posta üretir.
- HTTP yük testi okuma uçlarında yapılır. Sonuçlar test raporunda.
