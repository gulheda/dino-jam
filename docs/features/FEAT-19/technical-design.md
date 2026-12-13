# FEAT-19 Oyuncu paneli (çapa ekran): teknik tasarım

## 1. Kapsam

- SCR-07 Oyuncu paneli (`/panel`, katılımcı rolü). Çapa ekran tanımı `docs/ui-anchor-screens.md`'de.
- İlgili gereksinimler: FR-06 (eğitim), FR-08 (devam), FR-09 (yaratıcı girdi), FR-14 (duyuru).
- Diğer rollerin (eğitmen, jüri, organizatör, admin) paneli değişmez.

## 2. Veri

Yeni tablo yok. Başarımlar kayıttan türetilir. "Yeni açıldı" bildirimi istemcide `localStorage` ile bir kez gösterilir; sunucuya yazılmaz.

## 3. Servis (`src/server/services/player.ts`)

`playerDashboard(db, actor, eventId, now)`: yalnızca o etkinliğin katılımcısı çağırabilir, değilse `ForbiddenError`. Mevcut servisleri birleştirir:

- `event`: ad, aktif bölüm, sıradaki bölüm ve başlangıcı.
- `progress`, dört çubuk:
  1. başvuru: gönderildi, inceleniyor, kabul, onaylandı (0–4);
  2. devam: oran / 100, eşik;
  3. yaratıcı girdi: dolu / gerekli;
  4. teslim: sürüm yüklendi, kesinleşti, yayında (0–3).
- `nextTask`: kural sırasına göre tek görev ve bağlantısı:
  1. şimdi süren oturum;
  2. açık sandıkta eksik girdi;
  3. seçilmemiş jam rolü;
  4. jam sürerken teslim edilmemiş oyun;
  5. sıradaki oturum;
  6. geçerli sertifika;
  7. hiçbiri yoksa duyurular.
- `team`: ad ve kişi sayısı, ya da `null`. `game`: oyun özeti.
- `news`: bu etkinliğin son 3 duyurusu, okunmuş/okunmamış.
- `achievements`: kampa kabul, ilk yoklama, sandık doldu, takım kuruldu, oyun teslim, sertifika. Her biri açık ya da kilitli.

## 4. Ekran

Katılımcı rolünde `/panel` SCR-07 kabuğunu çizer:
- sol "envanter" menüsü;
- üstte HUD şeridi (etkinlik, aktif bölüm, sıradaki bölüme geri sayım);
- 4 `ProgressBar`;
- "Sıradaki görev" `HudCard`;
- takım kartı (boşsa "Henüz takımın yok" ve Dino etrafa bakar);
- son duyurular, başarımlar;
- mevcut kartlar: jam rolü, devam ayrıntısı, jam, sertifika.

Yeni açılan başarım için "BAŞARIM AÇILDI" `DinoToast` gösterilir (zıplayan Dino; hareket kapalıysa animasyonsuz).
