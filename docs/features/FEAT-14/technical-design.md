# FEAT-14 · Duyuru ve bildirim: teknik tasarım

## 1. Kapsam

- FR-14.1: rol ve etkinlik hedefli, planlı yayınlanan duyurular uygulama içinde ve e-postayla iletilir; okunma durumu tutulur.
- FR-14.2: e-posta şablonları ve son tarih hatırlatmaları yapılandırılabilir.
- Ekranlar:
  - SCR-27: organizatör "Duyurular" sekmesi, şablonlar alt sekmesiyle.
  - SCR-07 parçası: HUD zili (okunmamış rozeti) ve `/bildirimler`.
- Kabul testi yok (P2); birim testleri yazılır.

## 2. Veri (migrasyon 0014_notifications)

- `announcements` aşağıdaki alanları kazanır:
  - `audience role[]`: boşsa etkinlikteki herkes.
  - `is_public` (varsayılan true): vitrinde görünür. Mevcut kayıtlar vitrinde kalır.
  - `send_email` (bool), `emailed_at`, `created_by`, `updated_at`.
  - `published_at`, planlı yayın zamanıdır; boşsa taslaktır.
- `announcement_reads`: announcement_id FK cascade, user_id FK cascade, read_at; PK(announcement_id, user_id).
- `email_templates`: event_id FK cascade, key, subject, body, updated_by, updated_at; PK(event_id, key). Satır yoksa koddaki varsayılan kullanılır.
- `reminder_sends`: event_id, kind, user_id, deadline_at, sent_at; PK(event_id, kind, user_id, deadline_at). Aynı son tarih için kişiye bir kez gider; son tarih değişirse yenisi gider.
- Ayar `reminders`: `{ confirmHours: 24, inputsHours: 24, submissionHours: 3 }`. Son tarihten kaç saat önce gönderileceğini belirler; 0 kapalı demektir.

## 3. Alıcı ve görünürlük

- Alıcılar: etkinlikte `audience` rollerinden birine sahip kişiler. Audience boşsa etkinlikteki tüm roller.
- Organizatör ve yönetici, etkinliğin tüm duyurularını görür.
- Uygulama içi liste: yayın zamanı gelmiş, kişinin etkinliği ve rolüyle eşleşen duyurular. Taslak ve planlı duyuru görünmez.
- Vitrin: yalnızca `is_public` ve yayınlanmış olanlar.

## 4. Şablonlar (`src/lib/mail-templates.ts`)

- Her anahtar için şunlar tanımlıdır: ad, açıklama, izinli yer tutucular (`{{name}}`, `{{event}}`…), varsayılan konu ve gövde.
- `renderMail(key, payload, override?)` konu ve düz metin gövdeyi üretir; bilinmeyen yer tutucu boş kalır.
- Kaydetme kuralları:
  - Yalnızca izinli yer tutucular kullanılabilir.
  - Konu en çok 150, gövde en çok 4000 karakter.
  - Bağlantı yer tutucusu (`{{link}}` ya da `{{activation}}`) olan şablonda gövdeden bu yer tutucu silinemez; aksi halde e-posta işe yaramaz.
- Teslimde (`deliverOutbox`) etkinliğin şablonu okunur ve `transport.send` çağrısına `subject` ve `text` eklenir.

## 5. Servis sözleşmeleri (`src/server/services/notifications.ts`)

| Fonksiyon | Yetki | Hata |
| --- | --- | --- |
| `saveAnnouncement(db, actor, eventId, input, id?, now)` | `event.manage` | 422; e-postası gitmiş duyuru 409 |
| `deleteAnnouncement(db, actor, id, now)` | `event.manage` | 409 e-postası gittiyse |
| `listAnnouncementsAdmin(db, actor, eventId, now)` | `event.manage` | okunma sayısı / alıcı sayısı ile |
| `myNotifications(db, actor, now)` | oturum | — |
| `unreadCount(db, actor, now)` | oturum | — |
| `markRead(db, actor, id, now)`, `markAllRead` | alıcı | 404 görünmüyorsa |
| `dispatchAnnouncements(db, now)` | sistem | yayın zamanı gelen, `send_email` işaretli ve gönderilmemiş duyuruyu kilitler, alıcılara outbox yazar |
| `sendReminders(db, now)` | sistem | aşağıda |
| `listTemplates`, `saveTemplate`, `resetTemplate`, `previewTemplate` | `event.manage` | 422 |

Hatırlatma türleri:
- `confirm`: kabul edilmiş ama onay vermemiş aday; son tarih `confirm_deadline`.
- `inputs`: girdisi eksik katılımcı; son tarih girdi son tarihi, sandık dağıtılmadıysa.
- `submission`: oyunu kesinleşmemiş takımın üyeleri; son tarih `jam_ends_at`.

Pencere: `deadline - hours <= now < deadline`.

## 6. Zamanlama

`kickJobs` artık duyuru dağıtımı ve hatırlatmaları da çalıştırır. `src/instrumentation.ts` sunucu açıkken dakikada bir `kickJobs` çağırır (test ortamında ve `JOB_TICKER=off` iken kapalı). Üretimde ayrı bir zamanlayıcı FEAT-22'de değerlendirilir.

## 7. Eş zamanlılık

- Duyuru e-postası: `UPDATE … SET emailed_at = now WHERE id = ? AND emailed_at IS NULL RETURNING`; aynı duyuruyu iki çalıştırıcı göndermez.
- Hatırlatma: `reminder_sends` PK + `ON CONFLICT DO NOTHING RETURNING`; yalnızca yeni satır için outbox yazılır.
- Okunma: PK + `ON CONFLICT DO NOTHING`.

## 8. Denetim

`announcement.saved`, `announcement.deleted`, `announcement.emailed` {recipients}, `mail_template.saved`, `mail_template.reset`. Hatırlatma gönderimi denetime yazılmaz; `reminder_sends` kaydı yeterlidir.
