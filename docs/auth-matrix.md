# DINO JAM: Yetki matrisi

Kaynak: `src/server/auth/can.ts` (ADR-0003). Bu tablo koddaki `RULES` nesnesinin birebir karşılığıdır; testi `tests/unit/can.test.ts` ve AT-07.

## Kurallar

- Rol **yalnızca atandığı etkinlikte** geçerlidir. Bir etkinliğin organizatörü başka bir etkinliğe erişemez (AT-07).
  - İstisna: `event_id` boş olan genel atamalar (ör. admin).
- "sahibi": kişi bu eylemi yalnızca kendi kaydında yapabilir (kendi başvurusu, kendi hakedişi).
- Servisler her işleme `can()` ile başlar. Sayfa ve route'lar yetkisiz kaynakta 404 döner.
- Arşivlenmiş etkinlikte yönetim işlemleri salt okunurdur.

## Eylem × rol

| Eylem | Aday | Katılımcı | Eğitmen | Yrd. eğitmen | Jüri | Organizatör | Admin |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `event.read_private` | — | — | — | — | — | ✓ | ✓ |
| `event.manage` | — | — | — | — | — | ✓ | ✓ |
| `event.theme.publish` | — | — | — | — | — | ✓ | ✓ |
| `application.read` | sahibi | sahibi | sahibi | sahibi | sahibi | ✓ | ✓ |
| `application.review` | — | — | — | — | — | ✓ | — |
| `application.decide` | — | — | — | — | — | ✓ | ✓ |
| `attendance.manage` | — | — | ✓ | ✓ | — | ✓ | ✓ |
| `jam.support` | — | — | ✓ | ✓ | — | ✓ | ✓ |
| `payout.read` | sahibi | sahibi | sahibi | sahibi | sahibi | ✓ | ✓ |
| `jury.score` | — | — | — | — | ✓ | — | — |
| `system.manage` | — | — | — | — | — | — | ✓ |
| `media.post` | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `media.moderate` | — | — | — | — | — | ✓ | ✓ |

## Servis düzeyinde ek kurallar (sahiplik ve üyelik)

| Kaynak | Kural |
| --- | --- |
| Başvuru | Aday kendi başvurusunu takip bağlantısıyla ya da oturumla görür; süre içinde günceller. Kararı `application.decide` verir. |
| Transkript | Yalnızca başvuru sahibi ve `application.read` (AT-06). Süre dolunca silinir (FR-21.2). |
| Takım üssü, oyun kaydı | Yalnızca takım üyeleri yazar. Organizatör izler. Son tarihten sonra kilitlenir (AT-13). |
| Oyun dosyası ve görselleri | Yayındaysa herkes görür. Yayında değilse takım, organizatör ve jüri. |
| Jüri puanı | Yalnızca atanmış jüri, kendi puanı; gönderildikten sonra değişmez (AT-14). |
| Medya | Paylaşan, `media.moderate` ve görünürlüğe göre etkinlik üyeleri ya da herkes (FR-15.2). Kişi etiketi yalnızca üyelere görünür. Etiketini yalnızca etiketlenen kaldırabilir. |
| Hakediş | Eğitmen kendi hakedişini görür (sahibi). Tarife ve onay `payout.read` sahibi organizatörde. |
| Ekip görevi | Organizatör oluşturur ve siler. Durumu atanan kişi ya da organizatör değiştirir. Atanan kişi organizatör, eğitmen, yardımcı eğitmen ya da jüri olmalıdır (FR-17.3). |
| Çalışma alanı | `event.manage`. Takım kendi yerini takım üssünde görür (FR-17.2). |
| Belge şablonu ve ön izleme | `event.manage` (FR-16.3). |
| Sertifika doğrulama | Numarayı bilen herkes. İptal edilen belge geçersiz görünür (FR-16.2). |
| Kullanıcı ve rol yönetimi | `system.manage` (admin). |
