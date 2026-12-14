# FEAT-24 Teknik tasarım: etkinlik bilgisi, ekip, görünürlük, ön izleme, profil

## 1. Kapsam

Ödev metni maddeleri ve kapatılan eksikler (bkz. `docs/odev-uyum-denetimi.md`):

- **01:** kullanıcı profil düzenleme.
- **02:**
  - etkinlik konumu, iletişim bilgisi ve kuralları;
  - organizatör ve eğitmenlerin vitrinde gösterilmesi;
  - bölüm görünürlük ayarları;
  - yayın öncesi ön izleme.
- **18:** arşivde eğitim programı, ekip, sponsorlar ve yarışma teması.

Yeni gereksinimler: FR-01.6, FR-02.6–02.8, FR-18.2. Yeni kabul testi yok; birim testleri aşağıda.

## 2. Veri (migrasyon 0019)

- **`users`:**
  - `phone`, `title`, `bio` (metin, boş olabilir);
  - `public_profile` (boolean, varsayılan false). Kişi kendi açmadıkça vitrinde görünmez.
- **`events`:** `location`, `contact_email`, `rules` (metin, boş olabilir).
- **Etkinlik ayarlarına yeni bölüm `visibility`:**
  - `showQuota`, `showTeam`, `showSponsors`, `showFaq`, `showRules`;
  - hepsinin varsayılanı açık.

## 3. Servis sözleşmeleri

**`profile.ts`**
- `getProfile(db, actor)`: kendi profilini döndürür. Giriş yapmış olmak yeterli.
- `updateProfile(db, actor, raw)`:
  - doğrulayan şema `profileInput`:
    - ad 3–120 karakter;
    - telefon `+`, rakam, boşluk ve tire, 7–20 karakter;
    - unvan en çok 80, tanıtım en çok 400 karakter.
  - Unvan, tanıtım ve "herkese açık" seçeneği yalnızca ekip rolü olana (organizatör, eğitmen, eğitmen yardımcısı, jüri) yazılır.
  - Denetim kaydı `user.profile_updated` olarak, değer içermeden yazılır.
- `eventStaff(db, eventId)`:
  - profili açık ve aktif ekip üyelerini döndürür;
  - alanlar yalnızca ad, unvan, tanıtım ve rol etiketleri. E-posta ve telefon hiç seçilmez.

**`event-admin.ts` / `updateEventInfo`**
- Yeni alanlar: `location` (en çok 160 karakter), `contactEmail` (e-posta biçimi), `rules` (en çok 4000 karakter).
- Yetki: `event.manage`.
- `copyEvent` bu alanları da kopyalar.

**`events.ts` / `getLandingData(db, now, preview?)`**
- Yayın ön izlemesi:
  - `preview = {eventId, actor}` verilirse taslak dahil o etkinlik gösterilir.
  - `event.manage` yetkisi yoksa `ForbiddenError` verir; sayfa bunu 404 gösterir.
  - Etkinlik bulunamazsa `NotFoundError` verir.
- Görünürlük ayarında kapalı olan bölümün verisi (SSS, sponsorlar, ekip, kurallar) sunucuda boşaltılır; istemciye gönderilmez.

**`archive.ts` / `getArchivedEvent`**
- Yeni alanlar:
  - `location`;
  - `theme`: `getJamState` üzerinden okunur, açıklanma zamanı geçmediyse null (AT-11 kuralı korunur);
  - `program`: eğitim oturumlarının başlığı ve tarihleri;
  - `sponsors` ve `staff`.

## 4. Sunucu eylemleri

- `updateProfileAction`: `/profil` formundan çalışır, kaydedince `/` sayfasını yeniden doğrular.
- `updateEventInfoAction`: yeni alanları okur.
- `updateSettingsAction`: `visibility` bölümündeki onay kutularını boolean olarak okur.

## 5. Eş zamanlılık

Yok. Tek satırlık güncellemelerdir; aynı anda yapılan iki kayıtta son yazan kazanır.

## 6. Kişisel veri

- Telefon yalnızca kişinin kendisine görünür.
- Ekip listesi açık rıza (`public_profile`) ister.
- Arşivde katılımcı adı yer almaz; yalnızca profili açık ekip üyeleri görünür.
