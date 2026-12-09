# FEAT-05 · Kabul ve katılım onayı: teknik tasarım

Tarih: 2026-12-09 · Skill: detailed-design

## 1. Kapsam
- Gereksinimler: FR-05.1–05.5.
- Kabul testleri: AT-02 (eş zamanlı kabulde kota aşılmaz), AT-04 (e-posta hatasında kabul korunur), AT-05 (tek kullanımlık bağlantı; FEAT-01'de geçti, burada aktivasyon akışıyla yeniden doğrulanır).
- Ekranlar: SCR-23 (organizatörün kabul ve davet ekranı), SCR-06 (Lobi'deki davetiye kartı).

## 2. Veri (migrasyon `0005_admission.sql`)

`applications` tablosuna eklenenler:

| Kolon | Anlamı |
| --- | --- |
| `decided_at` | Kabul, yedek veya ret kararının verildiği an |
| `confirm_deadline` | Katılım onayının son anı (`kabul anı + selection.confirmationDays`) |
| `responded_at` | Adayın evet ya da hayır yanıtı verdiği an |
| `waitlist_rank` | Yedek sırası; 1 sıradaki ilk yedektir |

`email_outbox` tablosuna eklenenler:

| Kolon | Anlamı |
| --- | --- |
| `event_id` | E-postanın ait olduğu etkinlik |
| `application_id` | E-postanın ait olduğu başvuru |
| `run_at` | Bir sonraki gönderim denemesinin zamanı |

İndeks: `email_outbox (status, run_at)`.

Kontenjanı dolduranlar: `accepted` ve `confirmed` durumundaki başvurular.

## 3. Servis sözleşmeleri (`services/admission.ts`)

Yeni `can()` eylemi: `application.decide`. Organizatör ve admin yapabilir.

| Fonksiyon | Yetki | Davranış |
| --- | --- | --- |
| `decide(actor, appId, "accept" \| "waitlist" \| "reject")` | `application.decide` | Aşağıda ayrıca anlatılıyor. |
| `applyShortlist(actor, eventId)` | `application.decide` | Asil listeyi boş kontenjan kadar kabul eder, yedek listeyi sırasıyla yedeğe alır. Puanlanmamış adaylara dokunmaz. |
| `respondToInvitation(token, "yes" \| "no")` | Lobi takip belirteci | `accepted` ve süre dolmadıysa `confirmed` ya da `declined` olur. Süre dolmuşsa veya karar verilmişse 409. `declined` olursa sıradaki yedek davet edilir. |
| `expireInvitations(now)` | Sistem | Süresi geçmiş `accepted` başvurular `declined` olur; her biri için yedek davet edilir. |
| `deliverOutbox({transport, now, limit})` | Sistem | Aşağıda ayrıca anlatılıyor. |
| `retryEmail(actor, outboxId)` | `application.decide` | Başarısız e-postayı yeniden sıraya alır. |
| `listAdmissions(actor, eventId)` | `application.read` | Sayılar (kontenjan, kabul, onay, kalan) ve kararlı başvurular; her biri için son e-postanın durumu. |

`decide` ayrıntısı:
- **Kabul.** Tek bir transaction içinde:
  1. `SELECT … FROM events WHERE id = $1 FOR UPDATE` ile etkinlik satırı kilitlenir.
  2. Doluluk sayılır; kontenjan doluysa 409 döner.
  3. Durum `accepted` yapılır, son onay tarihi yazılır.
  4. E-postaya göre kullanıcı bulunur ya da oluşturulur (`mustChangePassword`); etkinlikte `participant` rolü atanır.
  5. Aktivasyon belirteci üretilir; kullanıcının şifresi zaten varsa bu adım atlanır.
  6. `application_accepted` e-postası outbox'a yazılır.
  7. Denetim kaydı yazılır.
- **Yedek.** `waitlist_rank` = mevcut en büyük sıra + 1.
- **Ret.** Durum `rejected` yapılır; `application_rejected` e-postası outbox'a yazılır.
- Karar yalnızca `submitted`, `under_review` ya da `waitlisted` durumundaki başvuruya verilebilir; başka durumda 409.

Yedek daveti (`inviteNext`):
- Aynı kilit altında çalışır.
- Kontenjanda yer varsa en küçük `waitlist_rank`'lı yedek kabul edilir; e-posta şablonu `waitlist_invited` olur.

`deliverOutbox` ayrıntısı:
- `pending` ve vakti gelmiş e-postalar kiralanır.
- Gönderim başarılıysa durum `sent` olur.
- Gönderim başarısızsa deneme sayısı artar ve e-posta 1, 5, 15, 60 dakika sonra yeniden denenir; 5. denemede `failed` olur.
- Kabul kaydına hiçbir koşulda dokunulmaz (AT-04).

Posta taşıyıcısı (`MailTransport.send({to, template, payload})`):
- Geliştirmede `devTransport` e-postayı gönderilmiş sayar; `/dev/posta` sayfasında görülür.
- SMTP adaptörü FEAT-22'de eklenecek.

## 4. Eş zamanlılık
- Kabul ve yedek daveti, etkinlik satırının kilidi altında sayar ve yazar. İki paralel kabulden yalnızca biri son yeri alır (AT-02).
- Onay yanıtı koşullu `UPDATE … WHERE status = 'accepted' AND confirm_deadline > now` ile verilir. Çift tıklama ikinci kez yazamaz.

## 5. Arka plan
`kickJobs` sırasıyla şunları çalıştırır:
1. GitHub işleri
2. `expireInvitations`
3. `deliverOutbox`

`npm run jobs` aynı sırayı izler.

## 6. Route ve action'lar
- `/yonetim/etkinlikler/[id]/kabul` (SCR-23): `decideAction`, `applyShortlistAction`, `retryEmailAction`.
- Aday kartında (SCR-22) Kabul, Yedek ve Ret düğmeleri.
- `/lobi/basvuru?k=` (SCR-06): `respondAction`.

## 7. Denetim kayıtları
- `application.accepted`
- `application.waitlisted`
- `application.rejected`
- `application.confirmed`
- `application.declined`
- `application.expired`
- `application.waitlist_invited`
- `email.retried`
