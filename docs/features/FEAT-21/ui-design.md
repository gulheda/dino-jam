# FEAT-21 ekran tasarımı

## SCR-28 Sponsor, bütçe ve envanter: `/yonetim/etkinlikler/[id]/butce`

- Yüzey: Kontrol odası. Konsept B (sade tablolar ve grafikler).
- Etkinlik sekmelerinde "Hakediş"ten sonra "Bütçe".

### Bölgeler

- Başlık şeridi: bölüm çipleri (Sponsorlar, Gelir / gider, Envanter, İkram).
- Özet kartları: Toplam gelir, Toplam gider, Bakiye (eksi bakiye kırmızı), Katılımcı başına.
- "Maliyet kalemleri" kartı:
  - kategori başına XP çubuğu: tutar ve giderdeki payı;
  - Raporlar sekmesine bağlantı (dışa aktarma).
- "Gelir ve ayni destek" kartı: sponsor nakit katkısı, gelir kalemleri, ayni destek listesi ("gidere yazılmaz").
- Sponsorlar:
  - tablo: ad (web adresi varsa bağlantı), seviye, nakit, ayni destek, vitrin rozeti;
  - satırda "Düzenle" açılır formu ve Sil düğmesi;
  - altta ekleme formu.
- Gelir / gider:
  - tablo: tarih, GELİR/GİDER rozeti, kategori, açıklama, işaretli tutar, Sil;
  - ekleme formunda tek seçim kutusu: "Gider · Mekân", "Gelir · Hibe" gibi.
- Envanter ve görev dağılımı:
  - tablo: malzeme, kategori, maliyet, kaynak ("Bağış / mevcut", "Satın alma" ya da sponsor adı), yer;
  - satır içi form: durum, miktar, sorumlu (etkinlik ekibi), Kaydet ve Sil.
- İkram planı:
  - tablo: zaman, öğün, kişi, kişi başı maliyet, toplam (sponsorluysa SPONSORLU rozeti), tedarikçi.

### Durumlar

- Boş: her bölümde Dino etrafa bakar ve ilk eylemi anlatır.
- Hata: alan hatası alanın altında, genel uyarı formun başında.
- Başarı: formda "… eklendi" uyarısı; özet ve çubuklar yeniden hesaplanır.
- Arşivlenmiş etkinlik: formlar ve işlem düğmeleri gizlenir, tablolar salt okunur.

### Erişilebilirlik

- Satır içi alanların `aria-label`'ı malzeme adını içerir.
- Maliyet çubuğunun `aria-label`'ı tutarı ve payı söyler.

## Vitrin sponsor şeridi (SCR-01, SCR-03)

- Açılış sayfasında SSS'den önce "Sponsorlar" bölümü.
- Yalnızca vitrinde gösterilen sponsorlar listelenir: seviye etiketi ve ad. Ad, varsa web adresine bağlantıdır (`rel="sponsored"`).
- Tutar gösterilmez.
- Kenarlık rengi: ana sponsor kupa rengi, altın sponsor camgöbeği.

## Raporlar sekmesi

- "Bütçe" kartında gelir, gider, bakiye, katılımcı başına maliyet ve en büyük 4 kalem yer alır; ayrıntı bağlantısı Bütçe sekmesine gider.
- Eğitmen hakedişi ayrı kartta.
- Dışa aktarmada "Bütçe", "Maliyet kalemleri" ve "Ayni destekler" tabloları yer alır.
- Yıllar arası raporda gelir ve gider sütunları vardır.
