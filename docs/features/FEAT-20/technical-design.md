# FEAT-20 Medya ve sosyal: teknik tasarım

## 1. Kapsam

- FR-15.1: katılımcılar fotoğraf ve video paylaşır; beğeni, yorum, etiket ve şikâyet yapar; organizatör moderasyon yapar; canlı duvar yalnızca onaylı içeriği gösterir. Albüm tasarım dokümanında (modül 15) yer alır.
- Ekranlar:
  - SCR-17 Medya duvarı (`/medya`, Vitrin + Oyuncu);
  - canlı paylaşım ekranı (`/medya/canli`, arcade görünümü);
  - medya ayrıntısı (`/medya/[id]`);
  - organizatör moderasyonu (`/yonetim/etkinlikler/[id]/medya`).
- Bağlantılı yerler:
  - haritadaki Park kapısı açılır (FEAT-18);
  - arşiv sayfasına medya bölümü eklenir (FR-18.1).

## 2. Veri (migrasyon `0016_media`)

- `media_items`: etkinlik, yükleyen, tür (`photo|video`), depolama anahtarı, içerik türü, boyut, açıklama (≤ 280), albüm (≤ 40, isteğe bağlı), durum (`pending|approved|rejected|hidden`), moderatör, moderasyon anı, gerekçe, oluşturma.
- `media_likes`: PK (medya, kullanıcı). Kişi başı bir beğeni.
- `media_comments`: medya, kullanıcı, metin (≤ 500), gizli mi, oluşturma.
- `media_tags`: PK (medya, etiket). Etiketler konu etiketidir (`#jam`, `#ekip`): küçük harf, 2–24 karakter, harf/rakam/tire, en fazla 5. Kişi etiketlemesi yoktur; kişisel veri yayılmaz.
- `media_reports`: PK (medya, kullanıcı), gerekçe, çözüm anı. Aynı kişi bir kez şikâyet eder.

## 3. Yetki

`can()` iki yeni eylem alır:
- `media.post`: etkinlikte katılımcı, eğitmen, yardımcı eğitmen, jüri, organizatör ya da admin. Paylaşma, beğeni, yorum ve şikâyet.
- `media.moderate`: organizatör ve admin.

## 4. Servis (`src/server/services/media.ts`)

- `uploadMedia(db, actor, eventId, input, file, store, now)`:
  - Doğrulama, istemcinin MIME türüne güvenmeden imza ile yapılır:
    - fotoğraf: JPEG, PNG, WebP, GIF; ≤ 10 MB;
    - video: MP4 ve MOV; ≤ 50 MB;
    - SVG, HTML, HEIC/AVIF ve WebM reddedilir. WebM'in etiket bloğu güvenle silinemediği için kabul edilmez.
  - Gizlilik: fotoğraftan EXIF/XMP/metin meta verisi (GPS dahil) silinir.
    - JPEG: APP1–APP15 ve COM;
    - PNG: tEXt, iTXt, zTXt, eXIf, tIME;
    - WebP: EXIF ve XMP parçaları.
  - JPEG'te yalnızca yön bilgisi (Orientation) yeni ve tek etiketli bir EXIF'te korunur. Böylece telefon fotoğrafları yan dönmez.
  - GIF: yorum ve XMP uzantıları atılır; döngü bilgisi (NETSCAPE2.0) kalır.
- MP4 ve MOV'da `moov` ve `trak` içindeki `udta`, `meta`, `uuid` ve `XMP_` kutuları boyu korunarak `free` yapılır; böylece ofsetler bozulmaz.
  - Kota: kişi başı günde 20 yükleme.
  - Yeni içerik `pending` durumunda başlar. Organizatörün yüklediği içerik doğrudan `approved` olur.
- `listWall(db, viewer, eventId, { album, tag })`:
  - herkes yalnızca `approved` içeriği görür;
  - yükleyen kendi bekleyen içeriğini de görür;
  - beğeni sayısı ve izleyenin beğenip beğenmediği döner;
  - yükleyen adı herkese açık duvarda yoktur.
- `getMedia`, `toggleLike`, `addComment`, `hideComment`, `reportMedia`, `moderate(approve|reject|hide)`, `moderationQueue`.
- Şikâyet eşiği: aynı içerik 3 farklı kişiden şikâyet alırsa otomatik `hidden` olur ve moderasyon kuyruğuna düşer.
- `readMediaFile(db, actor, id, store)`:
  - onaylı içerik herkese açıktır (taslak etkinlik hariç);
  - diğer içerik yalnızca yükleyene ve moderatöre açıktır;
  - başkasına 404 döner.
- Denetim kaydı: `media.moderated`, `media.auto_hidden`, `media.comment_hidden`.

## 5. Dosya sunumu (`/api/medya/[id]`)

- `Content-Type` sunucunun belirlediği türdür.
- `X-Content-Type-Options: nosniff` ve `Content-Security-Policy: sandbox; default-src 'none'`.
- `Content-Disposition: inline` (yalnızca resim ve video).
- Önbellek:
  - onaylıysa `public, max-age=300`;
  - değilse `private, no-store`.
- Video için tek aralıklı `Range` desteği vardır: 206 döner, geçersiz aralıkta 416.

## 7. Demo verisi

`seed-media.ts` sentetik piksel-art PNG'ler üretir. Yalnızca geliştirmede çalışır ve medya varsa bir şey eklemez.
- 2027 için: 3 onaylı kare (organizatörün) ve 1 bekleyen kare (katılımcının);
- 2025 arşivi için: 2 kare.

## 6. Canlı duvar

`/medya/canli` tam ekran arcade görünümüdür:
- onaylı fotoğrafları 6 saniyede bir değiştirir;
- 20 saniyede bir `/api/medya?event=` JSON'unu yoklar ve yeni onaylananları sıraya ekler;
- hareket kapalıysa geçiş animasyonu yoktur.
