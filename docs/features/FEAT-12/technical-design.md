# FEAT-12 · Eğitim kampı: teknik tasarım

## 1. Kapsam

- FR-06.1: organizatör çok eğitmenli oturumları takvimde planlar; değişiklikte katılımcılar bildirim alır.
- FR-06.2: eğitmen materyal yükler; katılımcı soru sorar ve oturumu değerlendirir.
- Ekran: SCR-08 (eğitim takvimi ve eğitim detayı). Organizatör için "Eğitim" sekmesi eklenir.
- Kabul testi yok (P2); birim testleri yazılır.

## 2. Veri (migrasyon 0012_training)

- `training_sessions` + `description` (text, varsayılan ''), `updated_at`. `instructor_id` baş eğitmen olarak kalır (yoklama ve hakediş zaten kullanıyor).
- `session_instructors`: session_id FK cascade, user_id FK; PK(session_id, user_id). Baş eğitmen de bu tabloda bulunur; tek doğruluk kaynağı burası, `instructor_id` ilk eğitmenin kopyası.
- `material_kind` enum: `file`, `link`
- `session_materials`: id, session_id FK cascade, kind, title, storage_key, content_type, size_bytes, url, uploaded_by, created_at. CHECK türe göre alan.
- `session_questions`: id, session_id FK cascade, user_id, body, answer, answered_by, answered_at, created_at.
- `session_feedback`: session_id, user_id, rating 1–5 (CHECK), comment, created_at, updated_at; PK(session_id, user_id).

Bildirim: değişiklik ve iptalde etkinliğin her katılımcısına ve eğitmenine `email_outbox` satırı yazılır (`session_changed` / `session_cancelled`). Gerçek gönderim ve uygulama içi bildirim FEAT-14. Satırlar aynı transaction'da yazılır.

## 3. Yetki

- Görüntüleme (takvim, detay, materyal indirme): etkinliğin katılımcısı, eğitmenleri, organizatör.
- Materyal yükleme/silme, soru yanıtlama: oturumun eğitmenlerinden biri ya da `event.manage`.
- Soru sorma ve değerlendirme: etkinliğin katılımcısı. Değerlendirme oturum başladıktan sonra açılır.
- Değerlendirmeler isimsiz okunur: eğitmen ortalamayı ve yorumları görür, kimin yazdığını görmez.

## 4. Servis sözleşmeleri (`src/server/services/training.ts`)

| Fonksiyon | Yetki | Hata |
| --- | --- | --- |
| `planSession(db, actor, eventId, sessionPlanInput, now)` | `event.manage` | 422 (eğitmen etkinlikte değil, bitiş ≤ başlangıç) |
| `updateSession(db, actor, sessionId, sessionPlanInput, now)` | `event.manage` | 404, 422; değişen alan varsa bildirim |
| `cancelSession(db, actor, sessionId, reason, now)` | `event.manage` | 409 yoklaması alınmış |
| `listSchedule(db, actor, eventId, now)` | görüntüleme | 403 |
| `getSessionDetail(db, actor, sessionId, now)` | görüntüleme | 404 (yetkisizse de) |
| `addMaterial(db, actor, sessionId, input, upload?, store)` | eğitmen/organizatör | 422 tür/boyut |
| `deleteMaterial`, `readMaterial(db, actor, materialId, store)` | yükleme / görüntüleme | 404 |
| `askQuestion`, `answerQuestion` | katılımcı / eğitmen | 403, 404 |
| `rateSession(db, actor, sessionId, {rating, comment}, now)` | katılımcı | 409 başlamadı |

Materyal dosyası: PDF, ZIP, PNG, JPG, PPTX; en çok 25 MB; içerik imzasıyla denetlenir. Depo anahtarı `materials/<rastgele>`. İndirme `/api/materyal/[id]` route'undan, `Content-Disposition: attachment` ve `nosniff` ile (ADR-0005).

Hakediş: `syncWorkLogs` artık `session_instructors`'daki herkese kayıt açar.

## 5. Eş zamanlılık

Değerlendirme: PK + upsert. Plan değişikliği: oturum satırı `FOR UPDATE`, bildirim aynı transaction'da.

## 6. Denetim

`training.session_planned`, `training.session_updated` {fields}, `training.session_cancelled`, `training.material_added`, `training.material_deleted`. Soru ve değerlendirmeler denetime yazılmaz.
