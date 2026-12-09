# FEAT-07 · Eğitmen ücretleri ve hakediş: teknik tasarım

Tarih: 2026-12-09 · Skill: detailed-design

## 1. Kapsam
- **Gereksinimler:** FR-07.1–07.4.
- **Kabul testleri:**
  - AT-16: tarife değişse de onaylanmış hakediş değişmez.
  - AT-17: süre düzeltmesi denetim kaydına yazılır.
  - AT-18: eğitmen başkasının ücretini okuyamaz.
- **Ekran:** SCR-24, eğitim planlama ve hakediş. Görünüm sade bir finans tablosu; oyun dili kullanılmaz.

## 2. Veri (migrasyon `0007_payouts.sql`)
Para birimi kuruştur ve tamsayı olarak tutulur.

**`pay_rates`** (tarifeler)
- Alanlar: `id`, `event_id`, `user_id` (boş olabilir), `session_id` (boş olabilir), `hourly_kurus`, `created_by`, `created_at`.
- `UNIQUE NULLS NOT DISTINCT (event_id, user_id, session_id)`: aynı kapsam için tek tarife olur.

**`work_logs`** (süre kayıtları)
- Alanlar: `id`, `session_id`, `user_id`, `role` (`instructor` ya da `assistant_instructor`), `planned_minutes`, `minutes`, `status` (`pending` ya da `approved`), `approved_by`, `approved_at`, `created_at`.
- `UNIQUE (session_id, user_id)`: bir kişinin bir oturumda tek süre kaydı olur.

**`payouts`** (hakediş kayıtları)
- Alanlar: `id`, `event_id`, `user_id`, `work_log_id`, `kind` (`regular` ya da `correction`), `minutes`, `hourly_kurus`, `amount_kurus`, `status` (`approved` ya da `paid`), `reason`, `created_by`, `created_at`, `paid_at`.
- Satır yazıldıktan sonra yalnızca `status` ve `paid_at` değişebilir. Tutar ve saat ücreti onay anında dondurulur (FR-07.2).

## 3. Tarife çözümü
Bir süre kaydının saat ücreti şu sırayla aranır; ilk bulunan kullanılır:
1. Oturum + kişi tarifesi
2. Oturum tarifesi
3. Kişi tarifesi
4. Ayarlardaki rol varsayılanı: `payouts.instructorHourly` ya da `payouts.assistantHourly` (TL; kuruşa çevrilir)

Tutar = round(dakika × saat ücreti / 60).

## 4. Servis sözleşmeleri (`services/payouts.ts`)
`payout.read` eylemi organizatör ve admine açıktır; kişi kendi kaydını sahibi olarak okur.

| Fonksiyon | Yetki | Davranış |
| --- | --- | --- |
| `setRate(actor, eventId, {email?, sessionId?, hourly})` | `event.manage` | Aynı kapsamda tarife varsa üzerine yazar. Denetim: `payout.rate_set`. Onaylanmış hakedişleri etkilemez (AT-16). |
| `removeRate(actor, rateId)` | `event.manage` | Tarifeyi siler. |
| `syncWorkLogs(db, eventId, now)` | sistem | Bitmiş oturumların eğitmenine, oturum süresiyle süre kaydı açar. Mevcut kaydı değiştirmez. |
| `recordWork(actor, sessionId, {email, minutes})` | `event.manage` | Yardımcı eğitmen ya da ek eğitmen için süre kaydı ekler. Kişinin etkinlikte eğitmen rolü olmalı, yoksa 422. |
| `correctMinutes(actor, workLogId, {minutes, reason})` | `event.manage` | Gerekçe zorunlu. Kayıt beklemedeyse dakika güncellenir. Kayıt onaylıysa, onaydaki saat ücretiyle farkı içeren bir `correction` hakedişi eklenir. Her iki durumda denetim: `payout.minutes_corrected {from, to, reason}` (AT-17). |
| `approveWork(actor, workLogId)` | `event.manage` | Saat ücretini çözer ve `payouts` satırını yazar (anlık görüntü). Kayıt `approved` olur. Denetim: `payout.approved`. İkinci onay 409. |
| `markPaid(actor, payoutId)` | `event.manage` | `approved` → `paid`. Denetim: `payout.paid`. |
| `listPayouts(actor, eventId, now)` | `payout.read` (etkinlik) | Bekleyen kayıtlar güncel tarifeyle tahmini tutarla gelir. Onaylılar ve düzeltmeler dondurulmuş tutarla gelir. Kişi bazlı toplamlar içerir. |
| `myPayouts(actor, eventId, now)` | kendi kaydı | Yalnızca kendi satırları ve toplamı (FR-07.4). |
| `getPayout(actor, payoutId)` | `payout.read` + sahiplik | Başkasının kaydına 403 (AT-18). |
| `payoutsCsv(actor, eventId)` | `payout.read` (etkinlik) | Excel uyumlu CSV. Denetim: `payout.exported`. |

## 5. Route
- **`/yonetim/etkinlikler/[id]/hakedis`** (SCR-24):
  - tarifeler
  - süre kayıtları (onay, düzeltme, ek eğitmen)
  - kişi toplamları
  - CSV indirme
- **`GET /api/etkinlikler/[id]/hakedis`**: CSV. Oturumsuz 401, yetkisiz 403.
- **`/panel`**: eğitmen için "Hakedişim" kartı; yalnızca kendi kayıtları.

## 6. Denetim kayıtları
- `payout.rate_set`
- `payout.rate_removed`
- `payout.work_recorded`
- `payout.minutes_corrected`
- `payout.approved`
- `payout.paid`
- `payout.exported`
