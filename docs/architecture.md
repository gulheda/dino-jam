# DINO JAM — Mimari Dokümanı

Sürüm 0.1 · 8 Aralık 2026 · Kararların gerekçeleri `docs/adr/` altındadır.

## 1. Bağlam (C4 seviye 1)

```mermaid
flowchart LR
    V["Ziyaretçi / öğrenci"] --> S["DINO JAM platformu"]
    P["Katılımcı, eğitmen, jüri"] --> S
    O["Organizatör, yönetici"] --> S
    S --> M["E-posta servisi (SMTP)"]
    S --> G["GitHub API"]
    S --> F["S3 uyumlu depolama"]
```

## 2. Konteynerler (C4 seviye 2)

| Konteyner | Teknoloji | Sorumluluk |
| --- | --- | --- |
| Web uygulaması | Next.js 16 (App Router), React 19, TypeScript strict | Vitrin, paneller, server action ve route handler'lar |
| Veritabanı | PostgreSQL (yerelde ve testte PGlite) | Tüm kalıcı veri, kısıtlar, kilitler |
| Arka plan işçisi | pg-boss (aynı kod tabanı, ayrı süreç) | E-posta outbox, PDF, GitHub çağrıları |
| Oyun alanı | `play.` alt alanı, statik dosya sunucusu | HTML5 oyunları izole çalıştırma |
| Depolama | S3 uyumlu, özel + genel kova | Transkript, materyal, medya, oyun dosyaları |

## 3. Katmanlar

```
src/app               Sunum: sayfa, bileşen, server action. İş kuralı yok.
  ↓
src/server/services   Uygulama servisleri: Zod doğrulama → can() → iş kuralı.
  ↓
src/server/db         Drizzle şeması, transaction, SELECT … FOR UPDATE.
src/server/infra      E-posta, depolama, kuyruk, GitHub adaptörleri.
```

Kurallar: sayfalar veritabanına doğrudan erişmez; her servis fonksiyonu `can(actor, action, resource)` ile başlar; dış servis çağrıları istek içinde yapılmaz, outbox/kuyruğa yazılır.

## 4. Veri modeli özeti

Tam şema: `src/server/db/schema.ts`; 64 tablonun tam ER diyagramı: `docs/er-diagram.md`. Ana gruplar tasarım dokümanındaki "Veritabanı taslağı" ile aynıdır. Çekirdek tablolar (FEAT-00):

```mermaid
erDiagram
    users ||--o{ event_role_assignments : "rol"
    events ||--o{ event_role_assignments : "etkinlikte"
    events ||--o{ event_themes : "sürümler"
    events ||--o{ event_stages : "bölümler"
    events ||--o{ announcements : "duyurular"
    events ||--o{ applications : "başvurular"
    users ||--o{ applications : "sahibi"
    users ||--o{ audit_logs : "aktör"
```

Veritabanı kuralları: `UNIQUE(event_id, student_no)` (başvuru), `UNIQUE(event_id, version)` (tema), `UNIQUE(user_id, event_id, role)` (rol). Tema satırları hiç güncellenmez; etkinlik `current_theme_id` ile aktif sürümü gösterir.

## 5. Güvenlik mimarisi

- Kimlik: Argon2id (`@node-rs/argon2`), sunucu tarafı oturum tablosu, HttpOnly + Secure + SameSite=Lax çerez.
- Yetki: `src/server/auth/can.ts` — rol + etkinlik + sahiplik. Roller yalnızca atandıkları etkinlikte geçerlidir.
- Girdi: Zod şemaları (`*.schema.ts`) istemci ve sunucuda ortak.
- Başlıklar: `next.config.ts` (nosniff, Referrer-Policy, X-Frame-Options); CSP ve HSTS canlıya almada eklenir.
- Oyunlar: ayrı origin + `sandbox="allow-scripts"`, `allow-same-origin` yok.
- Tehdit modeli: `docs/threat-model.md` (STRIDE), yetki matrisi: `docs/auth-matrix.md`.

## 6. Hata yönetimi

`src/server/errors.ts`: `AppError` → `ValidationError` (422), `ForbiddenError` (403), `NotFoundError` (404), `ConflictError` (409). Kullanıcıya yalnızca güvenli mesaj gider; Postgres hataları (ör. 23505) servis katmanında anlamlı hataya çevrilir.

## 7. Kararlar

- [ADR-0001](adr/0001-nextjs-typescript-tek-kod-tabani.md) Next.js + TypeScript tek kod tabanı
- [ADR-0002](adr/0002-drizzle-pglite.md) Prisma yerine Drizzle ORM, yerelde PGlite
- [ADR-0003](adr/0003-etkinlik-bazli-yetki.md) Etkinlik bazlı rol ve merkezi `can()`
- [ADR-0004](adr/0004-surumlu-degismez-tema.md) Sürümlü ve değişmez etkinlik teması
