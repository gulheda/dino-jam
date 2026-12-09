# FEAT-06 · Yoklama: teknik tasarım

Tarih: 2026-12-09 · Skill: detailed-design

## 1. Kapsam
- **Gereksinimler:** FR-08.1–08.4.
- **Kabul testleri:**
  - AT-08: süresi dolmuş QR kodu reddedilir.
  - AT-09: aynı oturuma ikinci yoklama reddedilir.
- **Ekran:** SCR-09 iki yüzlü:
  - "göster": eğitmen ya da organizatör QR'ı ekrana yansıtır.
  - "okut": katılımcı QR'ı telefonuyla okutur.
- **Ek yönetim ekranı:** oturum listesi ve devam oranı.
- **Kapsam dışı:** eğitim takvimi ve materyaller FEAT-12'ye kalıyor. Burada oturumun yalnızca en sade kaydı var: başlık, zaman, eğitmen.

## 2. Veri (migrasyon `0006_attendance.sql`)

### Tablolar

**`training_sessions`**

| Kolon | Not |
| --- | --- |
| `id` | |
| `event_id` | FK, cascade |
| `title` | |
| `starts_at` | |
| `ends_at` | `CHECK ends_at > starts_at` |
| `instructor_id` | FK users, boş olabilir |
| `location` | |
| `created_at` | |

İndeks: `event_id`.

**`attendance_codes`**

| Kolon | Not |
| --- | --- |
| `id` | |
| `session_id` | FK, cascade |
| `code_hash` | UNIQUE |
| `expires_at` | |
| `created_by` | |
| `created_at` | |

**`attendance`**

| Kolon | Not |
| --- | --- |
| `id` | |
| `session_id` | FK, cascade |
| `user_id` | FK, cascade |
| `status` | enum: `present`, `late`, `excused`, `absent` |
| `method` | enum: `qr`, `manual` |
| `recorded_by` | |
| `recorded_at` | |
| `note` | |

Kısıt: `UNIQUE(session_id, user_id)`. Bu, AT-09'u veritabanı düzeyinde sağlar.

**`attendance_changes`**

| Kolon | Not |
| --- | --- |
| `id` | |
| `attendance_id` | FK, cascade |
| `changed_by` | |
| `from_status` | |
| `to_status` | |
| `note` | |
| `changed_at` | |

Bu tablo değişiklik geçmişini tutar (FR-08.3).

### QR kodunun içeriği
- QR kodu bir bağlantı taşır: `/yoklama?k=<ham kod>`.
- Ham kod 32 bayt rastgele değerdir. Veritabanında yalnızca SHA-256 özeti saklanır.
- Kodun ömrü `attendance.qrTtlSeconds` ayarından gelir (varsayılan 30 sn).
- Ekran her ömrün sonunda yeni kod ister. Eski kod süresi dolana kadar geçerli kalır, böylece okutma sırasında kod değişirse yoklama kaybolmaz.

## 3. Yetki
Yeni `can()` eylemi `attendance.manage`:
- Etkinliğin `instructor`, `assistant_instructor`, `organizer` ve `admin` rollerine açıktır.
- Eğitmenler yalnızca kendi etkinliğinde yetkilidir; başka etkinlikte 403 alırlar.

Katılımcının yoklama verebilmesi için o etkinlikte `participant` rolü olmalıdır.

## 4. Servis sözleşmeleri (`services/attendance.ts`)

| Fonksiyon | Yetki | Davranış |
| --- | --- | --- |
| `createSession(actor, eventId, {title, startsAt, endsAt, location, instructorEmail?})` | `event.manage` | Doğrulama: bitiş başlangıçtan sonra; eğitmen e-postası varsa o kişi etkinlikte eğitmen ya da yardımcı eğitmen olmalı (değilse 422). |
| `deleteSession(actor, sessionId)` | `event.manage` | Yoklaması olan oturum silinemez (409). |
| `listSessions(actor, eventId)` | `attendance.manage` | Oturumlar, her birinin yoklama sayısıyla. |
| `issueQr(actor, sessionId, now)` | `attendance.manage` | `{code, expiresAt, ttlSeconds}` döner. |
| `checkIn(actor, code, now)` | Etkinlikte `participant` rolü | Ayrıntısı aşağıda. |
| `markAttendance(actor, sessionId, userId, status, note)` | `attendance.manage` | Ayrıntısı aşağıda. |
| `sessionRoster(actor, sessionId)` | `attendance.manage` | Katılımcılar ve durumları; değişiklik geçmişi sayısı. |
| `attendanceReport(actor, eventId, now)` | `event.manage` | Kişi başına devam oranı ve uyarı bayrağı. |
| `myAttendance(actor, eventId, now)` | Kendi kaydı | Oran, eşik, uyarı ve oturum listesi. |

**`checkIn` ayrıntısı:**
- Kod bulunamazsa ya da süresi dolmuşsa `InvalidTokenError` (410) döner (AT-08).
- Katılımcı olmayan kullanıcıya 403 döner.
- Varsayılan durum `present`. Oturum başladıktan 15 dakika sonra okutan `late` olur.
- İkinci okutma `UNIQUE` kısıtına takılır ve 409 döner (AT-09).

**`markAttendance` ayrıntısı:**
- Kayıt yoksa oluşturur. Varsa durumu değiştirir; eski ve yeni durum `attendance_changes` tablosuna yazılır.
- Her değişiklik `attendance.corrected` denetim kaydına da yazılır.

### Devam oranı (FR-08.4)
- Yalnızca bitmiş oturumlar hesaba katılır: `ends_at <= now`.
- Mazeretli (`excused`) oturum paydadan düşer.
- `present` ve `late` katılmış sayılır. Kaydı olmayan bitmiş oturum `absent` sayılır.
- Oran = katılınan / (bitmiş − mazeretli). Bitmiş oturum yoksa oran `null` olur.
- Oran `attendance.thresholdPercent` ayarının altındaysa uyarı verilir. Uyarı iki yerde görünür:
  - katılımcının panelinde (SCR-07 kartı)
  - organizatörün raporunda

E-posta ile uyarı FEAT-14'e (duyuru ve bildirim) kalıyor.

## 5. Route ve action'lar
- `/yoklama/oturum/[sessionId]` (SCR-09 göster):
  - QR, kalan süreyi gösteren çubuk ve yoklama listesi
  - action'lar: `issueQrAction`, `markAttendanceAction`
- `/yoklama?k=` (SCR-09 okut):
  - oturum yoksa giriş sayfasına yönlendirir, `next` ile geri döner
  - kod sayfa açılırken otomatik gönderilir (`checkInAction`)
- `/yonetim/etkinlikler/[id]/yoklama`: oturum ekleme ve silme, devam oranı tablosu
- `/panel`:
  - eğitmen için "Oturumlarım" listesi ve QR bağlantıları
  - katılımcı için "Devamım" kartı

## 6. Denetim kayıtları
- `attendance.session_created`
- `attendance.session_deleted`
- `attendance.corrected`

QR ile verilen yoklama denetime yazılmaz; `attendance` satırının kendisi kayıttır.
