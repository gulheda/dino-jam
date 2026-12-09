# FEAT-09 · Game Jam süreci: teknik tasarım

Tarih: 2026-12-09 · Skill: detailed-design

## 1. Kapsam
- **Gereksinimler:** FR-11.1–11.3.
- **Kabul testi:** AT-11, tema açıklanmadan okunamaz.
- **Ekranlar:**
  - SCR-12 Jam arenası (tema açılışı, geri sayım)
  - SCR-11 takım üssünün görev, devlog ve destek bölümleri
  - Kontrol odasında "Jam" sekmesi
  - `/destek` gelen kutusu (organizatör ve eğitmenler)

## 2. Tema gizliliği (AT-11)
- `events.jam_theme` sütununu yalnızca `services/jam.ts` okur. Okuma SQL'de koşulludur: `CASE WHEN theme_reveal_at <= now THEN jam_theme END`. Açıklanma zamanı gelmeden değer veritabanından hiç çıkmaz.
- Diğer servisler `events` satırını `eventColumns` ile okur. Bu, `jam_theme` dışındaki tüm sütunlardır (`services/event-columns.ts`). Böylece `select()` ile tüm satırı alan sorgular kaldırılır.
- **Organizatör için de yalnızca yazma:** tema kaydedildikten sonra açıklanana kadar arayüzde yalnızca "kaydedildi · n karakter" görünür. Organizatör temayı istediği zaman yeniden yazabilir.
- **Kaynak kodu denetimi:** AT-11 testi `jamTheme` alanının yalnızca izinli dosyalarda geçtiğini doğrular: `schema.ts`, `seed.ts`, `jam.ts`, `event-admin.ts` (kopyalarken `null` atar), `event-columns.ts`.
- **Otomatik açıklama:** SCR-12'deki geri sayım sıfıra inince istemci `GET /api/etkinlikler/[id]/jam` adresini çağırır. Yanıt yalnızca sunucu saati açıklama zamanını geçtiyse temayı içerir; istemci saati hiçbir şeyi açmaz.

## 3. Veri (migrasyon `0009_jam.sql`)
- **`events.jam_ends_at`:** jam bitişi.
- **`jam_extensions`:** `id`, `event_id`, `minutes`, `reason`, `from_ends_at`, `to_ends_at`, `created_by`, `created_at`. Kısıt: `CHECK(minutes > 0)`.
- **`team_tasks`:** `id`, `team_id`, `event_id`, `title`, `status`, `assignee_id`, `created_by`, `created_at`, `updated_at`.
  - `status` değerleri: `todo`, `doing`, `done`.
  - `team_id` silinirse kayıt da silinir (cascade).
- **`devlogs`:** `id`, `team_id` (cascade), `event_id`, `author_id`, `body`, `created_at`.
- **`support_tickets`:** `id`, `event_id`, `team_id`, `created_by`, `subject`, `body`, `status`, `reply`, `replied_by`, `replied_at`, `created_at`.
  - `status` değerleri: `open`, `answered`, `closed`.
  - Takım silinirse `team_id` boşalır (`set null`).
- **Yeni yetki eylemi `jam.support`:** instructor, assistant_instructor, organizer, admin.

## 4. Servis sözleşmeleri (`services/jam.ts`)

| Fonksiyon | Yetki | Davranış |
| --- | --- | --- |
| `getJamState(actor \| null, eventId, now)` | Herkes (yalnızca yayındaki etkinlik; organizatör taslağı da görür) | Döner: tarihler, `phase` (`waiting`, `revealed`, `running`, `ended`), `theme` (açıklanmadan `null`), `hasTheme`, uzatmalar. |
| `setJamTheme(actor, eventId, theme)` | `event.manage` | 2–120 karakter. Denetime değer yazılmaz, yalnızca uzunluk. Tema açıklandıktan sonra 409. |
| `extendJam(actor, eventId, {minutes, reason}, now)` | `event.manage` | 5–720 dakika, gerekçe zorunlu. Etkinlik satırı kilitlenir. `jam_ends_at` yoksa ya da jam bittiyse 409. Uzatma tabloya ve denetime yazılır. |
| `createTask`, `setTaskStatus`, `deleteTask` | Takım üyesi (üyelik her istekte okunur) | Jam bittikten sonra 409. |
| `addDevlog(actor, teamId, body)` | Takım üyesi | 10–2000 karakter. Jam bittikten sonra 409. |
| `openTicket(actor, teamId, {subject, body})` | Takım üyesi | Destek talebi açar. |
| `answerTicket(actor, ticketId, reply)` | `jam.support` | Talep "yanıtlandı" olur. |
| `closeTicket` | Talebi açan takımın üyesi ya da `jam.support` | Talep kapanır. |
| `teamBoard(actor, teamId)` | Takım üyesi ya da `event.manage` | Görevler, devloglar ve talepler. |
| `listTickets(actor, eventId)` | `jam.support` | Etkinliğin talepleri. |
| `jamMonitor(actor, eventId)` | `event.manage` | Her takım için görev ilerlemesi, devlog sayısı, açık talepler, son etkinlik zamanı. |

Bunlara ek olarak `resetTeams`, jam başladıktan sonra 409 verir. Böylece görevler ve devloglar kaybolmaz.

## 5. Route ve action'lar
- **`/jam`** (SCR-12):
  - Tema açıklanmadıysa: "TEMA AÇIKLANIYOR" geri sayımı.
  - Sıfıra inince API'den tema çekilir ve "LEVEL START" anı gösterilir.
  - Tema açıklandıysa: tema, jam bitiş geri sayımı ve uzatma notu.
- **`GET /api/etkinlikler/[id]/jam`:** JSON olarak `getJamState`. `Cache-Control: no-store`.
- **`/takim`:** görev panosu (yapılacak, yapılıyor, bitti), devlog ve destek talepleri.
- **`/yonetim/etkinlikler/[id]/jam`:** tema formu (yalnızca yazma), jam bitiş zamanı, uzatma ve geçmişi, takım izleme tablosu, destek kutusuna bağlantı.
- **`/destek`:** `jam.support` rolleri için talepler, yanıt verme ve kapatma.
- **Panel:** katılımcıya "Jam" kartı (geri sayım ve arenaya bağlantı), eğitmene açık talep sayısı.

## 6. Denetim kayıtları
- `jam.theme_set` (yalnızca uzunluk yazılır)
- `jam.extended`
- `jam.ticket_answered`

Görev ve devlog işlemleri denetime yazılmaz; zaten kendi tablolarında kayıt altındadır.
