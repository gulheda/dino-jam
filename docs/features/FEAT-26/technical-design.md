# FEAT-26 Teknik tasarım: medya görünürlüğü, kişi ve takım etiketleri

## 1. Kapsam

Ödev metni madde 15'teki iki eksik:
- kişi ve takım etiketleme;
- herkese açık / etkinliğe özel görünürlük.

Yeni gereksinimler: FR-15.2 ve FR-15.3.

## 2. Veri (migrasyon 0021)

- **`media_items.visibility`:** enum `public` | `event`.
  - Sütunun varsayılanı `public`, böylece eski kayıtlar değişmez.
  - Yükleme formunun varsayılanı `event`, gizliliği koruyan seçenek.
- **`media_people (media_id, user_id, tagged_by)`:** birincil anahtar (media_id, user_id); `user_id` üzerinde indeks.
- **`media_teams (media_id, team_id)`:** birincil anahtar (media_id, team_id); `team_id` üzerinde indeks.

## 3. Kurallar (`media.ts`)

**Görme kuralı (`visible`)**
- Moderatör her şeyi görür.
- Onaylı ve herkese açık içeriği herkes görür.
- Onaylı ve etkinliğe özel içeriği yalnızca etkinlik üyeleri (`media.post`) ve paylaşan görür.
- Onay bekleyen içeriği yalnızca paylaşan görür.
- Görmeyen kişi 404 alır.

**Herkese açık yüzeyler**
- Canlı duvar ve arşiv yalnızca onaylı ve herkese açık içeriği gösterir.
- Dosya yalnızca onaylı ve herkese açıksa önbelleğe alınabilir.

**Etiketler**
- Yalnızca bu etkinlikte rolü olan kişiler ve bu etkinliğin takımları etiketlenebilir.
- En çok 20 kişi, 10 takım. Kural dışı etiket `ValidationError` verir.
- Takım etiketi herkese görünür. Kişi etiketi yalnızca etkinlik üyelerine ve kısaltılmış adla ("Ada Y.") görünür.

**Yeni fonksiyonlar**
- `taggable(db, actor, eventId)`: etiket seçenekleri. Üye olmayana boş liste döner.
- `setMediaVisibility(db, actor, id, {visibility})`:
  - yalnızca paylaşan ya da moderatör değiştirebilir;
  - denetim kaydı `media.visibility_changed {from, to}`.
- `untagMe(db, actor, id)`:
  - etiketlenen kişi kendi etiketini kaldırır;
  - denetim kaydı `media.untagged_self`.

**Duvar süzgeçleri**
- Takım: `?takim=<id>`.
- Etiketlendiklerim: `?ben=1`.
- Üye olmayana süzgeç uygulansa da etkinliğe özel içerik dönmez.

**Moderasyon kuyruğu:** her paylaşımın görünürlüğü gösterilir.
