# FEAT-25 Teknik tasarım: oyun kaydı ayrıntıları

## 1. Kapsam

Ödev metni madde 12'deki oyun kaydı alanları:

- tür, motor, kullanılan teknolojiler;
- kapak görseli, ekran görüntüleri, tanıtım videosu;
- kaynak kodu / GitHub bağlantısı, oynanış talimatları;
- takım üyelerinin oyundaki görevleri.

Yeni gereksinimler: FR-12.4 ve FR-12.5. Yeni kabul testi yok; birim testleri aşağıda.

## 2. Veri (migrasyon 0020)

- **`games`:**
  - `genre`, `engine`, `technologies`, `source_url`, `trailer_url`: metin, boş olabilir;
  - `how_to_play`: metin, varsayılanı boş.
- **`team_members.game_role`:** metin, boş olabilir. Üyenin oyundaki görevi.
- **Yeni tablo `game_media`:**
  - sütunlar: `game_id` (silinince birlikte silinir), `kind`, `storage_key`, `content_type`, `size_bytes`, `position`, `created_by`;
  - `kind` değerleri `cover`, `screenshot`, `trailer`;
  - indeks `(game_id, kind, position)`.

## 3. Servis sözleşmeleri (`games.ts`)

**`saveGameInfo(db, actor, teamId, raw)`**
- Yetki: takım üyesi.
- Doğrulama:
  - tür ve motor en çok 40, teknolojiler en çok 300, oynanış en çok 2000 karakter;
  - bağlantılar yalnızca https; kullanıcı adı ya da şifre gömülü bağlantı reddedilir;
  - görev en çok 80 karakter.
- `roles`: kullanıcı kimliği → görev. Yalnızca bu takımın üyelerine yazılır; başka kimlik yok sayılır.
- Son tarih ve yayın kuralları FEAT-10'dakiyle aynıdır.

**`addGameMedia(db, actor, teamId, {kind}, bytes, store)`**
- Dosya türü içerikten tanınır (`prepareMedia`). Konum ve cihaz meta verisi silinir.
- Kapak ve ekran görüntüsü fotoğraf olmalı; video MP4 ya da MOV olmalı. Diğerleri `ValidationError`.
- Kapak ve video tektir: yenisi eskisinin yerine geçer, eski dosya depodan silinir.
- En çok 6 ekran görüntüsü; fazlası `ConflictError`.
- Oyun kaydı yoksa, oyun yayındaysa ya da son tarih geçtiyse `ConflictError`.
- Kilitli işlem: etkinlik ve oyun satırı `FOR UPDATE` ile okunur.

**`removeGameMedia(db, actor, teamId, mediaId, store)`**
- Kurallar eklemeyle aynı.

**`readGameMedia(db, actor, mediaId, store)`**
- Erişim oyun sayfasıyla aynı yardımcıdan (`gameAccess`) gelir:
  - oyun yayındaysa herkes görür;
  - değilse takım ve organizatör, kesinleşmişse jüri görür;
  - diğerlerine 404.

**`gameDetails(db, gameId, {fullNames})`**
- Döndürdükleri: künye, kapak, ekran görüntüleri, video, ekip görevleri.
- Tam ad yalnızca takıma ve organizatöre gösterilir. Herkese açık sayfada ve jüride soyadı kısaltılır ("Ada Y.").

**`listPublishedGames`**
- Liste için kapak kimliğini ve türü de döndürür.

## 4. Uç noktalar

- **`GET /api/oyun-medya/[id]`:**
  - başlıklar ortak `fileResponse` yardımcısından gelir: sandbox CSP, `nosniff`, aralıklı istek;
  - yayındaki dosya kısa süre önbelleğe alınabilir; yayında olmayan önbelleğe alınmaz;
  - medya duvarı yolu (`/api/medya/[id]`) da aynı yardımcıya taşındı.
- **Sunucu eylemleri:** `saveGameInfoAction` (görevler `role:<kimlik>` alanlarından gelir), `addGameMediaAction`, `removeGameMediaAction`.

## 5. Denetim kaydı

- `game.media_added` ve `game.media_removed`. Kayıtta yalnızca dosya türü tutulur.

## 6. Kişisel veri

- Herkese açık oyun sayfasında e-posta yok ve soyadı kısaltılır.
- Yüklemelerde konum ve cihaz meta verisi silinir.
