# FEAT-08 · Takım oluşturma: teknik tasarım

Tarih: 2026-12-09 · Skill: detailed-design

## 1. Kapsam
- **Gereksinimler:** FR-10.1–10.3.
- **Kabul testleri:**
  - AT-10: tasarımcı yetersizse takım üretilmez ve nedeni açıklanır.
  - AT-12: takımdan ayrılan üyenin yetkisi kalkar.
- **Ekranlar:**
  - SCR-25 takım oluşturucu
  - SCR-11 takım üssü, yalnızca üyeler bölümü (görev, devlog ve destek FEAT-09'da gelecek)

## 2. Veri (migrasyon `0008_teams.sql`)
- **`jam_skill` enum:** `developer`, `designer`, `artist`, `audio`.
- **`participant_skills`:** `event_id`, `user_id`, `skill`, `updated_at`. Birincil anahtar `(event_id, user_id)`.
- **`teams`:** `id`, `event_id`, `name`, `position`, `created_by`, `created_at`. Kısıt: `UNIQUE(event_id, name)`.
- **`team_members`:** `team_id`, `user_id`, `event_id`, `joined_at`.
  - Birincil anahtar `(team_id, user_id)`.
  - Kısıt `UNIQUE(event_id, user_id)`: bir etkinlikte herkesin tek takımı olur.
- **`team_changes`** (değişiklik geçmişi): `id`, `event_id`, `user_id`, `from_team_id`, `to_team_id`, `action`, `reason`, `changed_by`, `changed_at`.
  - `action` değerleri: `generated`, `moved`, `removed`, `added`, `reset`.
  - Takım silinse de geçmiş kalır. Bunun için takım adı da `from_team` ve `to_team` metin alanlarına yazılır.

Ayarlara bir alan eklenir: `teams.minDesigners` (0–5, varsayılan 1). Önceden kaydedilmiş ayarlarda bu alan yoksa varsayılan kullanılır.

## 3. Dağıtım algoritması (`lib/team-builder.ts`, saf fonksiyon)
**Girdi:** katılımcılar `{userId, skill | null}`, kural `{minSize, maxSize, minDesigners}`, tohum.

1. **Kontroller:**
   - n = 0 ise hata.
   - Takım sayısı k = ⌈n / max⌉. k × min > n ise hata: "n katılımcıyla min–max kuralına uygun takım kurulamaz".
2. **Tasarımcı kontrolü:** tasarımcı sayısı d, k × minDesigners'tan küçükse hata (AT-10). Mesajda kaç tasarımcı gerektiği ve kaç tane olduğu yazar.
3. **Karıştırma:** mulberry32 tohumuyla Fisher–Yates karıştırması yapılır. Aynı tohum her zaman aynı sonucu verir.
4. **Dağıtım:**
   - Önce her takıma minDesigners kadar tasarımcı sırayla verilir.
   - Kalanlar beceriye göre gruplanır (developer, artist, audio, kalan tasarımcılar, becerisi belirtilmemişler).
   - Her kişi en küçük takıma verilir; eşitlikte aynı beceriden en az kişisi olan takım seçilir.
   - Sonuçta takım boyları en fazla 1 farklı olur ve hepsi [min, max] aralığında kalır.
5. **Adlar:** dinozor adları (Raptor, Stego, …). Ad sayısı tükenirse ada numara eklenir.

**Çıktı:**
- Başarılıysa: `{ok: true, teams: [{name, members}]}`
- Başarısızsa: `{ok: false, reason}`

## 4. Servis sözleşmeleri (`services/teams.ts`)

| Fonksiyon | Yetki | Davranış |
| --- | --- | --- |
| `setSkill(actor, eventId, userId, skill)` | Kendisi (katılımcı) ya da `event.manage` | Becerisi kaydedilir. |
| `previewTeams(actor, eventId, seed)` | `event.manage` | Veritabanına yazmaz. Algoritma sonucunu, beceri dağılımını ve becerisi belirtilmemiş kişi sayısını döner. |
| `commitTeams(actor, eventId, seed)` | `event.manage` | Etkinlik satırı kilitlenir. Takım varsa 409. Kural karşılanmıyorsa `ValidationError(reason)` ve hiçbir satır yazılmaz (FR-10.2, AT-10). Geçmiş: `generated`. Denetim: `team.generated`. |
| `resetTeams(actor, eventId, reason)` | `event.manage` | Gerekçe zorunlu. Tüm takımları siler. Geçmiş: `reset`. Denetim: `team.reset`. |
| `moveMember(actor, eventId, userId, toTeamId \| null, reason)` | `event.manage` | Gerekçe zorunlu (FR-10.3). `null` takımdan çıkarır. Dolu takıma taşıma 409. Geçmiş ve denetim kaydı yazılır. |
| `listTeams(actor, eventId)` | `event.manage` | Takımlar, üyeler, takımsız katılımcılar ve geçmiş. |
| `getTeamSpace(actor, teamId)` | Takımın üyesi ya da `event.manage` | Üyelik her istekte veritabanından okunur. Ayrılan üye anında 403 alır (AT-12). |
| `myTeam(actor, eventId)` | Katılımcı | Kendi takımı ya da `null`. |

## 5. Route ve action'lar
- **`/yonetim/etkinlikler/[id]/takimlar`** (SCR-25), takım yoksa:
  - beceri dağılımı
  - `?tohum=` ile ön izleme
  - "Yeniden oluştur": yeni rastgele tohum
  - "Onayla ve kaydet"
  - kural hatası paneli
- **Aynı sayfa, takımlar varsa:**
  - takım kartları; her üyede "Taşı / çıkar" formu, gerekçeli
  - takımsız katılımcılar
  - geçmiş
  - "Takımları sıfırla"
- **`/takim`** (SCR-11): katılımcının takımı, üyeler ve rolleri. Takımı yoksa boş durum gösterilir.
- **`/panel`:** katılımcı için "Jam rolün" seçimi ve "Takımım" kartı.
- **Yapılandırma merkezi, "Takım" sekmesi:** "Takım başına en az tasarımcı" alanı.

## 6. Denetim kayıtları
- `team.generated`
- `team.reset`
- `team.member_moved`
- `team.skill_set`

Katılımcının kendi becerisini seçmesi denetime yazılmaz.
