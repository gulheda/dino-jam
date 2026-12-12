# FEAT-16 Etkinlik arşivi ve Hall of Fame: teknik tasarım

## 1. Kapsam

- FR-18.1: Arşivlenen etkinlik, kendi tema sürümüyle kalıcı bir sayfada oyunları, kazananları ve istatistikleriyle gösterilir. Kişisel veri yayımlanmaz.
- FR-02.3 / AT-20: Arşiv sayfası etkinliğin kendi `currentThemeId` sürümünü kullanır. Başka etkinliğe yeni tema yayımlamak arşivi etkilemez.
- Ekranlar: SCR-19 (arşiv listesi, yıl filtresi, arşiv etkinlik sayfası). SCR-16 (Sonuçlar ve Hall of Fame) zaten var; arşiv sayfası ondan kürsü ve ödülleri gösterir ve tam sıralama için ona bağlanır.
- Medya (FR-15) FEAT-20 ile gelecek; bu özellikte medya bölümü yok.

## 2. Veri

Yeni tablo ya da migrasyon yok. Etkinliğin arşivlenmesi FEAT-02'deki `setEventStatus(published → archived)` ile yapılır ve arşiv salt okunurdur.

## 3. Servis sözleşmeleri (`src/server/services/archive.ts`)

Vitrin okumasıdır, oturum gerektirmez, bu yüzden `can()` çağrılmaz (`getPublicResults` ile aynı ilke). Yalnızca `status = 'archived'` olan etkinlikler döner.

- `listArchive(db, { year?: number })`: `{ years: number[], events: { slug, name, year, tagline, tokens, teams, games }[] }`. Yıl filtresi yoksa tüm arşiv; bilinmeyen yıl boş liste döner.
- `getArchivedEvent(db, slug, now)`: `{ event, tokens, stages, stats, results, games }`. Bulunamazsa ya da arşivde değilse `NotFoundError` döner.
  - `stats`: yalnızca sayılar (başvuru, katılımcı, takım, teslim edilen oyun, yayındaki oyun, halk oyu, eğitim oturumu).
  - `results`: sonuç açıklama zamanı geçmişse kürsü ilk üç ve ödüller (`computeResults`), geçmemişse `null`. FR-13.3 kuralı arşivde de geçerlidir.
  - `games`: yalnızca `published` oyunlar (id, başlık, açıklama, takım adı).

## 4. Rotalar

- `GET /arsiv?yil=YYYY` (SCR-19 liste)
- `GET /arsiv/[slug]` (SCR-19 etkinlik sayfası). Arşivde değilse 404.

## 5. Gizlilik

Çıktıda ad, e-posta, öğrenci numarası, telefon, jüri adı, jüri yorumu ve tek tek jüri puanı yer almaz. Birim test, servis çıktısının JSON'unda bu alanların ve test kullanıcılarının e-postalarının bulunmadığını doğrular (NFR-SEC.7).

## 6. Eş zamanlılık / dış servis / denetim

Salt okuma: transaction, dış servis ya da denetim kaydı yok.
