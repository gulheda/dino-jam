# FEAT-13 · Ekran tasarımı

## SCR-10 Yaratıcı girdiler (`/girdiler`) · Oyuncu · Konsept B

- Üst: başlık "YARATICI GİRDİLER", son tarih sayacı (`Countdown`), tamamlanma `ProgressBar` ("3/5 girdi").
- Form üç `HudCard`: Kavramlar (`Field` × n), Renkler (piksel palet: 16 hazır kare + özel renk; seçili kare kalın çerçeve, altında hex), Cümle (`TextAreaField` × n, 160 karakter).
- Alt: "Sandığa koy" düğmesi. Bilgi: "Girdilerini kimse görmez; jam başlarken başka bir takımın sandığına düşer."
- Durumlar: yükleniyor (Dino koşar, genel), boş (Dino etrafa bakar: "Henüz girdi yok"), hata (alan hataları + genel uyarı), başarı ("Girdilerin sandıkta").
- Süre dolunca form salt okunur: kilitli sandık görseli ve kayıtlı girdiler.
- Klavye: palet `radiogroup`, ok tuşları; her kare `aria-label` ile renk adı + hex.
- Mobil: palet 8×2 ızgara, alanlar tek sütun.

Palet renkleri kullanıcı verisi seçenekleridir (arayüz rengi değil); `src/lib/creative.ts` içinde veri olarak durur.

## Girdiler sekmesi (`/yonetim/etkinlikler/[id]/girdiler`) · Kontrol odası

- Son tarih formu (`DateTimeField`), tamamlanma özeti ("12/18 katılımcı tamamladı").
- Havuz tablosu: tür, değer (renkte kare), yazan, durum; "Gizle" (gerekçe ister).
- "Sandıkları doldur" düğmesi; altında takım × girdi listesi. Tema açıklandıktan sonra kilitli.

## Takım sandığı (SCR-11 kartı)

- Tema açıklanmadan: kilitli sandık + açılma sayacı.
- Sonra: kavram rozetleri, renk kareleri, cümle alıntısı. Yazan gösterilmez.
