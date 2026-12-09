---
name: project-scaffolding
description: DINO JAM proje iskeleti (agentic-sdlc-kit aşama 6). Next.js + Drizzle + PostgreSQL/PGlite iskeletini kurmak, yeni paket/komut eklemek, CI veya test altyapısını değiştirmek, klasör yapısını sorgulamak için kullan.
---

# Proje iskeleti

## Klasör yapısı

```
src/app/            Next.js App Router sayfaları (sunum)
src/components/     tasarım sistemi bileşenleri (ui/) ve sahne parçaları (scene/)
src/server/db/      Drizzle şeması, bağlantı, migrasyon, seed
src/server/auth/    oturum, parola, can()
src/server/services/ modül iş kuralları (application.ts, events.ts …)
src/server/infra/   e-posta, depolama, kuyruk adaptörleri
src/styles/         tokens.css (üretilmiş) + globals.css
tests/acceptance/   AT-xx.test.ts (her kabul testi ayrı dosya)
tests/unit/         iş kuralı hesap testleri
drizzle/            üretilmiş SQL migrasyonları
docs/               SDLC çıktıları
```

## Komutlar

- `npm run dev` — geliştirme sunucusu (DATABASE_URL yoksa `.data/pglite` içinde PGlite).
- `npm run db:generate` — şemadan migrasyon üret; `npm run db:seed` — 3 örnek etkinlik + demo hesaplar.
- `npm test` — Vitest; her test dosyası kendi bellek içi PGlite veritabanını açar.
- `npm run tokens` — `tokens.json` → `src/styles/tokens.css`.
- `npm run typecheck`, `npm run lint`.

## Veritabanı

`DATABASE_URL` tanımlıysa `pg` sürücüsü (canlı/CI), değilse PGlite. Şema tek: `src/server/db/schema.ts`. Gerekçe: `docs/adr/0002-drizzle-pglite.md`.
