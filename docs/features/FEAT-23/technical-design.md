# FEAT-23 Başvuru ve seçimde ödev uyumu: teknik tasarım

Kaynak: ödev metni maddeleri 02, 03, 04 ve 10; eksiklerin tamamı `docs/odev-uyum-denetimi.md` belgesinde.

## 1. Kapsam

- **03** Genel not ortalaması (AGNO) ve kategori (programcı/tasarımcı) zorunlu alanlar olur.
- **03** Portfolyo, önceki deneyim, bilinen teknolojiler ve motivasyon isteğe bağlı alanlar olur.
- **03** Fakülte ve bölüm listesi etkinlik ayarlarından gelir.
- **03** Adayın e-posta adresi ve öğrencilik durumu doğrulanır.
- **03** Aday, başvuru süresi içinde başvurusunu güncelleyebilir.
- **04** Aday listesi AGNO ve kategoriye göre süzülüp AGNO'ya göre sıralanabilir.
- **04** AGNO, ayarlanabilir bir katkı olarak puana eklenebilir.
- **04** Tek tek (manuel) verilen kararlar gerekçe ister.
- **04** Dışa aktarılan listede AGNO ve kategori sütunları bulunur.
- **02** Kontenjan programcı ve tasarımcı için ayrı ayrı tanımlanabilir.
- **10** Kabul edilen adayın takım becerisi başvurudaki kategoriden gelir.

## 2. Veri (migrasyon `0018_application_compliance`)

**`applications` tablosuna eklenen sütunlar:**

| Sütun | Tür | Açıklama |
| --- | --- | --- |
| `category` | enum `application_category` | Varsayılan `programmer`. |
| `gpa_centi` | int | AGNO × 100. Kısıt: `CHECK 0–400`. Eski kayıtlarda boş kalabilir. |
| `portfolio_url`, `experience`, `technologies` | text | İsteğe bağlı alanlar. |
| `email_verified_at` | timestamp | E-posta doğrulandığı an. |
| `student_verified_at` | timestamp | Öğrenciliğin onaylandığı an. |
| `student_verified_by` | FK `users` | Onaylayan organizatör. |
| `updated_at` | timestamp | Son güncelleme. |

- `motivation` sütunu artık boş bırakılabilir.
- Yeni indeks: `(event_id, category, status)`.

**`events` tablosuna eklenen sütunlar:** `programmer_quota`, `designer_quota`.
- İkisi birlikte girilir ya da ikisi de boş kalır.
- İkisi de doluysa toplamları `quota` değerine eşit olmalıdır. Bu kural servis katmanında denetlenir.

**Ayarlar:**
- `selection.gpaBonus` (0–100, varsayılan 20): AGNO 4,00 olan adayın alacağı katkı puanı.
- `selection.githubBonus` (0–100, varsayılan 10): GitHub katkısı; %70 son 1 yıl katkı (300'de tavan), %30 açık repo (10'da tavan). `githubPoints()` `review.ts` içinde.
- `faculties.text`: fakülte ve bölüm listesi, her satırda `Fakülte: Bölüm, Bölüm` biçiminde.

## 3. Servisler

**`submitApplication`** (`application.ts`)
- Yeni alanları doğrular.
- AGNO 0–4 arasında, en çok iki ondalık basamaklı olmalıdır. Ondalık ayırıcı olarak virgül de kabul edilir.
- Fakülte ve bölüm ayardaki listede yoksa alan hatası verilir.

**`getApplicationStatus`**
- Takip bağlantısı yalnızca başvuru e-postasına gönderilir.
- Bağlantı ilk açıldığında `email_verified_at` yazılır; bu, e-posta adresinin sahibini kanıtlar.
- Dönen değer, başvurunun düzenlenip düzenlenemeyeceğini gösteren `canEdit` bilgisini de içerir.

**`getApplicationForEdit` / `updateApplication`**
- Yetki takip belirteciyle sağlanır.
- Güncelleme ancak başvuru penceresi açıkken ve başvurunun durumu `submitted` ya da `under_review` iken yapılabilir. Aksi hâlde 409 döner.
- Öğrenci numarası, e-posta ve etkinlik değiştirilemez.
- AGNO ya da transkript değişirse öğrencilik onayı düşer.

**`setStudentVerified`** (`application.review`)
- Organizatör transkripti inceleyip öğrenciliği onaylar ya da onayı kaldırır.
- Transkripti olmayan başvuru onaylanamaz. Onay denetim kaydına yazılır.

**`decide`** (`admission.ts`)
- Gerekçe zorunludur (5–500 karakter); denetim kaydına `application.manual_decision` olarak yazılır.
- E-posta doğrulanmamışsa ya da öğrencilik onaylanmamışsa kabul verilmez (409).
- İlgili kategorinin kontenjanı doluysa kabul verilmez (409).
- Kabul anında `participant_skills` tablosuna başvurudaki kategori yazılır (`designer` ya da `developer`).

**`buildShortlist` / `applyShortlist`**
- Listeye yalnızca puanlanmış ve doğrulanmış adaylar girer.
- Kategori kontenjanı tanımlıysa asil liste her kategoride kendi kontenjanı kadardır; yedek liste toplam puana göre sıralanır.
- Doğrulanmamış adaylar `unverified` sayısında gösterilir.

**`inviteNext`**
- Yer boşaldığında yalnızca doğrulanmış ve kategorisinde yer olan yedek davet edilir.

**`listCandidates`**
- Yeni süzgeçler: `category`, `minGpaCenti`. Yeni sıralama: `gpa`.
- `bonus` değerine AGNO katkısı (`AGNO / 4 × gpaBonus`) ve GitHub katkısı eklenir. "Yalnızca öncelikliler" filtresi bunlara değil, sınıf önceliği ve önceki ret işaretine bakar.
- Otomatik transkript ön incelemesi (`services/transcript.ts`, `unpdf`): PDF metninden son AGNO, "Balıkesir Üniversitesi" ibaresi ve öğrenci numarası okunur, aday kartında beyanla karşılaştırılır. Yalnızca ipucudur; öğrencilik onayı yine organizatördedir. Taranmış PDF'te metin yoksa "elle incele" uyarısı çıkar.

## 4. Eş zamanlılık

- Kategori kontenjanı sayımı, AT-02'deki gibi etkinlik satırı kilitlenerek (`FOR UPDATE`) yapılır.

## 5. Denetim kaydı

Yeni olaylar:
- `application.manual_decision` (karar ve gerekçe);
- `application.student_verified` ve `application.student_unverified`;
- `application.updated_by_applicant` (kişisel veri içermez).
