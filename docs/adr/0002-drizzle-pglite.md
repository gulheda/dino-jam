# ADR-0002: Prisma yerine Drizzle ORM, yerelde PGlite
Tarih: 2026-12-08 · Durum: kabul edildi
## Bağlam
Tasarım dokümanı Prisma önerdi. 8 Aralık 2026 itibarıyla Prisma'nın `latest` etiketi bir sürüm adayı (8.0.0-rc). Geliştirme makinesinde Docker ve yerel PostgreSQL yok; kabul testleri gerçek Postgres davranışına (UNIQUE ihlali, `FOR UPDATE`, transaction) dayanıyor.
## Karar
Drizzle ORM 0.45 (kararlı) + iki sürücü: `DATABASE_URL` varsa `node-postgres`, yoksa PGlite (WASM içinde gerçek PostgreSQL). Migrasyonlar `drizzle-kit generate` ile SQL olarak depoda.
## Sonuçlar
+ Docker'sız, her test dosyası kendi bellek içi Postgres'ini açar; testler hızlı ve izole.
+ SQL'e yakın API: `FOR UPDATE`, kısıtlar ve transaction açık.
− PGlite tek bağlantılıdır; eş zamanlılık testleri (AT-02, AT-24) yerelde sıralı çalışır. Bu testler CI'da gerçek Postgres servis konteyneriyle de koşar.
## Değerlendirilen alternatifler
Prisma 7 (önceki kararlı; PGlite adaptörü topluluk paketi), Kysely (migrasyon aracı zayıf).
