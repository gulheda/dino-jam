# FEAT-03 · Etkinlik ve tema editörü, yapılandırma merkezi — teknik tasarım

Tarih: 2026-12-09 · Skill: detailed-design

## 1. Kapsam

FR-02.1–02.4, FR-20.1, FR-03.4 (form alanı editörü). AT-20 (var), AT-15 (servis entegrasyonu).
Kapsam dışı: logo yükleme (genel kova FEAT-22 ile), ayarları okuyan modüller (FEAT-04…). Bu FEAT ayarları tanımlar ve saklar; sonraki FEAT'ler kodda sabit yerine `getEventSettings()` okur.

## 2. Veri

- `event_settings(event_id PK FK cascade, settings jsonb, updated_at, updated_by FK users)`; değer `eventSettingsSchema` ile doğrulanır, eksik alanlar varsayılanla tamamlanır (şema evrimi migrasyonsuz).
- `event_faqs(id, event_id FK cascade, position, question, answer)`; `UNIQUE(event_id, position)`.
- Tema sürümü `event_themes.tokens` aynı tablo; izinli anahtarlar: 7 renk (`color-bg-night`, `color-bg-sky`, `color-bg-sky-light`, `color-bg-surface`, `color-accent-neon`, `color-accent-cyan`, `color-accent-glow`), `font-display` (`pixelify` | `silkscreen`), `layout` (`sahne` | `sade`).
- Migrasyon `0003_event_admin.sql`.

## 3. Ayarlar (FR-20.1)

| Bölüm | Alanlar | Varsayılan | Okuyacak FEAT |
| --- | --- | --- | --- |
| `selection` | öncelikli sınıflar, sınıf bonusu, önceki ret bonusu, yedek sayısı, onay süresi (gün) | [2,3], 10, 5, 10, 3 | 04, 05 |
| `attendance` | devam eşiği %, QR süresi (sn) | 70, 30 | 06, 15 |
| `teams` | en az / en çok kişi | 3 / 5 | 08 |
| `creativeInputs` | takım başına girdi | 3 | 13 |
| `payouts` | eğitmen / yardımcı saat ücreti (TL) | 750 / 400 | 07 |
| `jury` | kriterler `{key, label, weight}`; toplam 100 (AT-15) | 4 kriter | 11 |
| `certificates` | asgari devam %, teslim şartı | 70, evet | 15 |

## 4. Servis sözleşmeleri (`src/server/services/event-admin.ts`)

Her fonksiyon `can(actor, "event.manage", {eventId})` ile başlar; arşivlenmiş etkinlik salt okunur (409).

| Fonksiyon | Not |
| --- | --- |
| `listManagedEvents(actor)` | admin: tümü; organizatör: kendi etkinlikleri |
| `getEventForEdit(actor, id)` | etkinlik, aşamalar, SSS, tema sürümleri, ayarlar, form alanları |
| `updateEventInfo(actor, id, input)` | ad, slug (benzersiz → 409), yıl, slogan, kontenjan (1–500), tarihler (kapanış > açılış) |
| `setEventStatus(actor, id, to)` | draft→published (en az bir aşama + başvuru tarihleri şart), published→archived, published→draft (başvuru yoksa) |
| `copyEvent(actor, sourceId, {name, slug, year})` | taslak; aşamalar/tarihler yıl farkı kadar kaydırılır; form alanları, SSS, ayarlar, güncel tema v1 olarak kopyalanır; başvurular kopyalanmaz; kopyalayan organizatör yeni etkinlikte organizatör olur |
| `replaceStages` / `replaceFaqs` / `replaceFormFields` | tüm liste tek transaction'da değişir |
| `publishThemeVersion(actor, id, tokens)` | izin listesi + kontrast: metin / zemin ≥ 4.5:1, birincil düğme (neon / mürekkep) ≥ 4.5:1 → aksi 422 |
| `getEventSettings(id)` / `updateEventSettings(actor, id, section, value)` | bölüm Zod ile; jüri kriterleri `validateCriteriaWeights` |

Denetim: `event.updated`, `event.status_changed`, `event.copied`, `event.stages_replaced`, `event.faqs_replaced`, `event.form_fields_replaced`, `event.settings_updated` (bölüm adıyla), `theme.publish` (var).

## 5. Route

- `/yonetim/etkinlikler` — liste + kopyala (SCR-21 girişi)
- `/yonetim/etkinlikler/[id]` — SCR-21: Genel, Durum, Aşamalar, SSS, Tema (canlı ön izleme, sürüm geçmişi, eski sürümü yeniden yayımla)
- `/yonetim/etkinlikler/[id]/ayarlar?sekme=` — SCR-29: sekmeli yapılandırma merkezi + başvuru formu alanları
Yetkisiz kullanıcıya 404. Liste düzenleyicileri (aşama, SSS, alan, kriter) istemcide satır ekler/siler ve tek gizli JSON alanı gönderir; sunucu tamamını Zod ile doğrular.

## 6. Eş zamanlılık

Tema sürümü `FOR UPDATE` ile (var). Ayar güncellemesi tek satır upsert; liste değiştirmeleri transaction.
