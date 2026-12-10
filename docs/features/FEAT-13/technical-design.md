# FEAT-13 · Yaratıcı girdiler: teknik tasarım

## 1. Kapsam

- FR-09.1: katılımcı yapılandırılabilir sayıda kavram, renk ve cümle girdisini son tarihe kadar gönderir; girdiler diğer katılımcılara gizlidir.
- Ekran: SCR-10 (`/girdiler`). Organizatör için "Girdiler" sekmesi; takım üssünde "Yaratıcı sandık" kartı; panelde tamamlanma kartı.
- Kabul testi yok (P2); birim testleri yazılır.

## 2. Akış

1. Organizatör sayıları (Yapılandırma merkezi → Girdiler: kavram, renk, cümle, takım başına) ve son tarihi (Girdiler sekmesi) belirler.
2. Katılımcı son tarihe kadar girdilerini kaydeder ve değiştirir. Kimse başkasının girdisini görmez; organizatör moderasyon için havuzu görür ve uygunsuz girdiyi gizler.
3. Son tarihten sonra organizatör "Sandıkları doldur" der: her takıma, kendi üyelerinin yazmadığı girdilerden `perTeam` adet çekilir. Türler sırayla dağıtılır (kavram, renk, cümle), bir girdi havuz yetmezse tekrar kullanılır.
4. Takım sandığını tema açıklandığında (`themeRevealAt`) görür; yazanın adı gösterilmez. Açıklamadan önce yeniden dağıtılabilir, sonra kilitlenir.

## 3. Veri (migrasyon 0013_creative)

- `events.inputs_close_at` (timestamptz, boş olabilir), `events.inputs_drawn_at`.
- `creative_kind` enum: `concept`, `color`, `sentence`.
- `creative_inputs`: id, event_id FK cascade, user_id FK cascade, kind, slot (int), value, hidden_at, hidden_by, hidden_reason, created_at, updated_at. UNIQUE(event_id, user_id, kind, slot); CHECK slot 0–9.
- `creative_draws`: team_id FK cascade, input_id FK cascade, event_id, position; PK(team_id, input_id), UNIQUE(team_id, position).
- Ayar `creativeInputs`: `{ concepts: 2, colors: 2, sentences: 1, perTeam: 3 }`. Eski kayıtlar (yalnız `perTeam`) yeni alanların varsayılanıyla okunur.

Son tarih: `inputs_close_at`; boşsa `theme_reveal_at`; ikisi de boşsa açık. `inputs_close_at` `theme_reveal_at`'ten sonra olamaz.

## 4. Doğrulama

- Kavram: 2–40 karakter, tek satır; aynı kişide aynı kavram (büyük/küçük harf fark etmez) iki kez olmaz.
- Renk: `#RRGGBB`, büyük harfe normalize edilir.
- Cümle: 10–160 karakter, tek satır.
- Boş alan kayıt silinmesi demektir (kısmi kayıt serbest); tamamlanma = dolu / istenen.

## 5. Servis sözleşmeleri (`src/server/services/creative.ts`)

| Fonksiyon | Yetki | Hata |
| --- | --- | --- |
| `myInputs(db, actor, eventId, now)` | katılımcı | 403 |
| `saveMyInputs(db, actor, eventId, raw, now)` | katılımcı | 409 süre doldu, 422 |
| `setInputsDeadline(db, actor, eventId, raw, now)` | `event.manage` | 422 tema açıklamasından sonra, 409 dağıtıldıysa |
| `inputPool(db, actor, eventId, now)` | `event.manage` | 403 |
| `hideInput(db, actor, inputId, reason, now)` | `event.manage` | 409 sandık açıldıysa |
| `drawInputs(db, actor, eventId, now, rng)` | `event.manage` | 409 süre dolmadı / tema açıklandı |
| `teamChest(db, actor, teamId, now)` | üye veya organizatör | 403 |
| `inputsProgress(db, actor, eventId, now)` | katılımcı (panel kartı) | — |

Dağıtım algoritması saf fonksiyon: `src/lib/creative-draw.ts`, `rng` dışarıdan verilir (test edilebilir).

## 6. Eş zamanlılık

`drawInputs` transaction içinde etkinlik satırını `FOR UPDATE` kilitler, eski dağıtımı siler, yenisini yazar. `saveMyInputs` kişi başına UNIQUE + upsert.

## 7. Denetim

`creative.deadline_set`, `creative.input_hidden` {reason}, `creative.drawn` {teams, inputs}. Girdi içeriği denetim kaydına yazılmaz.
