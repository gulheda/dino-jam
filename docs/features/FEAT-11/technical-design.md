# FEAT-11 · Jüri, kriterler, sonuçlar, halkın favorisi: teknik tasarım

## 1. Kapsam

- FR-13.1 dinamik kriter ve ağırlık. Yapılandırma merkezinde zaten var (AT-15, FEAT-03); buraya eşitlik kuralı eklenir.
- FR-13.2 jüri taslak puan ve geri bildirim kaydeder, yalnızca kendi puanını değiştirir → **AT-14**
- FR-13.3 eksik puan takibi, eşitlik kuralı, çoklu ödül, planlı açıklama
- FR-13.4 halkın favorisi: kişi başına tek oy, eş zamanlı oylar tutarlı → **AT-24**
- Ekranlar: SCR-15 jüri masası, SCR-16 sonuçlar, SCR-26 jüri ve kriter yönetimi

## 2. Veri (migrasyon 0011_jury)

- `events.results_reveal_at`, `events.voting_closes_at` (timestamptz, null olabilir)
- `jury_score_status` enum: `draft`, `submitted`
- `jury_scores`: id, event_id, game_id FK cascade, jury_id FK users, scores jsonb (kriter adı → 0–10 tam sayı), feedback text, status, submitted_at, created_at, updated_at. **UNIQUE(game_id, jury_id)**
- `award_kind` enum: `rank`, `criterion`, `special`, `public`
- `awards`: id, event_id, name, kind, rank (rank için 1..10), criterion (criterion için), game_id (special için, organizatör seçer), position. CHECK: türe göre gerekli alan dolu.
- `public_votes`: event_id, user_id, game_id, created_at. **PK(event_id, user_id)**: kişi başına tek oy veritabanında garanti.
- Ayar: `jury.tieBreak` ∈ `criteria` (varsayılan) | `shared`.

## 3. Puanlama kuralları

- Değerlendirilen oyunlar: kesinleşmiş ya da yayındaki oyunlar (`final_version_id` dolu).
- Ağırlıklı toplam = Σ (puan / 10 × ağırlık), 0–100 (aday değerlendirmesindeki `weighted` ile aynı).
- Oyunun skoru: **gönderilmiş** jüri puanlarının ağırlıklı toplamlarının ortalaması; taslaklar sayılmaz.
- Eksik: etkinlikteki jüri sayısı × oyun sayısı − gönderilmiş puan.
- Eşitlik (2 ondalıkta eşit toplam):
  - `criteria`: kriterler ayardaki sırayla ortalamaya bakılır.
  - `shared`: aynı sıra paylaşılır.
  - `criteria` ile de ayrılamayanlar paylaşır.
- Ödüller:
  - `rank` N: N. sıradaki oyun ya da oyunlar.
  - `criterion`: o kriterde en yüksek ortalama (eşitse paylaşılır).
  - `special`: seçilen oyun.
  - `public`: en çok oy (eşitse paylaşılır, oy yoksa boş).

## 4. Servis sözleşmeleri (`src/server/services/jury.ts`)

| Fonksiyon | Yetki | Hata |
| --- | --- | --- |
| `listJuryGames(db, actor, eventId)` | `jury.score` | 403 |
| `getJuryDesk(db, actor, gameId)` | `jury.score` (oyunun etkinliği) | 403, 404 |
| `saveJuryScore(db, actor, gameId, {scores, feedback, submit}, now)` | `jury.score`; satır her zaman `actor.userId`'ye yazılır | 422 kriter, 409 sonuç açıklandı / oyun kesin değil |
| `juryProgress(db, actor, eventId)` | `event.manage` | 403 |
| `setResultsSchedule(db, actor, eventId, {resultsRevealAt, votingClosesAt}, now)` | `event.manage` | 409 açıklanmış |
| `addAward` / `deleteAward` | `event.manage` | 422, 409 açıklanmış |
| `computeResults(db, eventId)` | iç | — |
| `getResultsPreview(db, actor, eventId)` | `event.manage` | 403 |
| `getPublicResults(db, eventSlug, now)` | herkes; açıklanmadan önce yalnızca `{revealed:false, revealAt}` döner | 404 |
| `castVote(db, actor, gameId, now)` | giriş yapmış herkes; kendi takımının oyununa oy yok | 409 tekrar / kapalı, 403 kendi oyunu |
| `myVote(db, actor, eventId)` | giriş | — |
| `teamFeedback(db, actor, teamId, now)` | üye; yalnızca açıklandıktan sonra, jüri adı olmadan | 403 |

AT-14: girdi şemasında jüri kimliği alanı yoktur (fazladan alan yok sayılır). Upsert hedefi `(game_id, actor.userId)` olduğundan başka jürinin satırına yazmanın yolu yoktur.

AT-24: `INSERT … ON CONFLICT DO NOTHING RETURNING`. Satır dönmezse 409. Sayım `count(*) GROUP BY game_id`.

## 5. Route / action

- Actions `src/app/actions/jury.ts`.
- Sayfalar: `/juri`, `/juri/[gameId]` (SCR-15), `/yonetim/etkinlikler/[id]/juri` (SCR-26), `/sonuclar/[slug]` (SCR-16), `/oyunlar` (yayındaki oyunlar listesi).
- Oy düğmesi SCR-14'te.

## 6. Eş zamanlılık

Oy: PK + ON CONFLICT. Puan: UNIQUE + upsert. Açıklama zamanı kontrolü `events` satırı `FOR UPDATE` altında.

## 7. Denetim

`jury.score_submitted` {gameId}, taslaklar yazılmaz; `results.scheduled`, `award.added`, `award.deleted`. Oylar denetime yazılmaz: kim kime oy verdi bilgisi tabloda kalır, ayrıca çoğaltılmaz.
