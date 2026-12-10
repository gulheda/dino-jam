# FEAT-10 · Oyun teslimi ve izole HTML5 oynatıcı — teknik tasarım

## 1. Kapsam

- FR-12.1 sürümlü kayıt; son tarihten sonra teslim/değişiklik reddi → **AT-13**
- FR-12.2 takım kesinleştirir; yayın organizatör onayıyla
- FR-12.3 ayrı origin + `sandbox="allow-scripts"` (allow-same-origin yok) → **AT-23**
- Ekranlar: SCR-13 (teslim, "SAVE GAME" slotları), SCR-14 (oyun sayfası + oynatıcı)

**Son tarih** = `events.jam_ends_at` (süre uzatmaları bu alanı zaten ileri taşır). Ayrı bir teslim alanı açılmadı: jam bitince pano da salt okunur, kural tek.

## 2. Veri (migrasyon 0010_games)

- `game_status` enum: `draft`, `submitted`, `published`
- `game_build_kind` enum: `html`, `zip`, `link`
- `games`: id, event_id FK, team_id FK **UNIQUE** (takım başına bir oyun), title, description, status, final_version_id (FK game_versions, null), submitted_at, published_at, published_by, created_at, updated_at
- `game_versions`: id, game_id FK cascade, number (UNIQUE(game_id, number)), kind, entry_path (zip/html), external_url (link), notes, play_key (rastgele 32 karakter, UNIQUE), total_bytes, created_by, created_at
- `game_assets`: version_id FK cascade, path, storage_key, content_type, size_bytes; PK(version_id, path)

Dosyalar BlobStore'a `game/<rastgele>` anahtarıyla yazılır; `files` tablosu (kişisel belgeler) kullanılmaz.

## 3. Paket kuralları (`src/lib/game-package.ts`, saf)

- `.html` tek dosya ≤ 50 MB → giriş `index.html`
- `.zip` ≤ 50 MB sıkıştırılmış, ≤ 150 MB açılmış, ≤ 1000 dosya; `fflate.unzipSync` filtresinde `originalSize` toplamı denetlenir (zip bombası)
- Yol: `..`, mutlak yol, ters bölü, NUL reddedilir; `__MACOSX/` ve `.DS_Store` atlanır; tek üst klasör varsa soyulur; kökte `index.html` şart
- `link`: yalnızca `https://` (itch.io, GitHub vb.), oynatıcı yerine dış bağlantı düğmesi
- İçerik türü uzantıdan; `.gz`/`.br` → `Content-Encoding` + alttaki tür (Unity WebGL)

## 4. Servis sözleşmeleri (`src/server/services/games.ts`)

| Fonksiyon | Yetki | Hata |
| --- | --- | --- |
| `getTeamGame(db, actor, teamId)` | üye veya `event.manage` | 403, 404 |
| `saveGameInfo(db, actor, teamId, gameInfoInput, now)` | üye | 409 son tarih / yayınlanmış |
| `saveVersion(db, actor, teamId, versionInput, upload?, now, store)` | üye | 409 son tarih (AT-13), 409 kesinleşmiş, 422 paket |
| `finalizeGame(db, actor, teamId, {versionId}, now)` | üye | 409 son tarih, 422 sürüm yok |
| `unfinalizeGame(db, actor, teamId, now)` | üye | 409 son tarih / yayınlanmış |
| `setPublished(db, actor, gameId, publish:boolean)` | `event.manage` | 409 kesinleşmemiş |
| `listEventGames(db, actor, eventId)` | `event.manage` | 403 |
| `getGamePage(db, actor|null, gameId)` | yayınlıysa herkes; değilse üye, `event.manage`, `jury.score` | 404 (varlığı sızdırılmaz) |
| `resolvePlayAsset(db, playKey, path, store)` | anahtar = yetenek | 404 |

Son tarih kontrolü transaction içinde `events` satırı `FOR UPDATE` kilitlenerek, sunucu saatiyle yapılır; yükleme blob'ları önce yazılır, transaction reddederse silinir.

## 5. Route / action

- Server actions `src/app/actions/games.ts` (bodySizeLimit 52 MB)
- `GET /oyna/[key]/[...path]` → oyun dosyası. Başlıklar:
  - `Content-Security-Policy: sandbox allow-scripts allow-pointer-lock; frame-ancestors <APP_ORIGIN>` (doğrudan açılsa bile opak origin)
  - `Cross-Origin-Resource-Policy: cross-origin`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, max-age=300`
  - Oturum okunmaz, `Set-Cookie` yok. `PLAY_ORIGIN` tanımlıysa farklı Host'tan gelen istek 404.
- Genel güvenlik başlıkları (`X-Frame-Options: DENY`) `/oyna/*` dışında uygulanır.
- `GamePlayer` iframe: `src = PLAY_ORIGIN + /oyna/<key>/<entry>`, `sandbox="allow-scripts allow-pointer-lock"`, `allow="fullscreen; gamepad"`, `referrerpolicy="no-referrer"`.
- Yerelde `PLAY_ORIGIN=http://127.0.0.1:3000` (ana site `localhost`): farklı origin, çerez paylaşılmaz. Üretimde `play.` alt alanı (FEAT-22).

## 6. Eş zamanlılık

`saveVersion`, `finalizeGame`, `unfinalizeGame`, `saveGameInfo`: event satırı + game satırı kilidi; sürüm numarası `max+1` kilit altında.

## 7. Denetim

`game.version_saved` {number, kind, bytes}, `game.finalized` {versionId}, `game.unfinalized`, `game.published`, `game.unpublished`, `game.late_rejected` (AT-13 izi; transaction dışında yazılır).
