# FEAT-05 · Ekranlar

## SCR-23 Kabul ve davet yönetimi
Kontrol odası, konsept B. Route: `/yonetim/etkinlikler/[id]/kabul`, sekme adı "Kabul".

**Bölgeler**
- **Sayaç kartları (HudCard):** Kontenjan, Kabul (onay bekleyen), Onaylayan, Boş yer. Bir ProgressBar doluluğu gösterir.
- **Toplu işlem:** "Asil listeyi uygula" düğmesi ve açıklaması: "N aday kabul edilecek, M aday yedeğe alınacak". Puanlanmamış aday varsa uyarı gösterilir.
- **Tablo:** aday, durum rozeti, son onay tarihi (kalan gün), yedek sırası, e-posta durumu (`GÖNDERİLDİ`, `SIRADA`, `HATA · yeniden dene`) ve eylemler.

**Durumlar**
- **Boş:** Dino etrafa bakar ve "Henüz karar verilmedi. Önce Adaylar sekmesinden puanla." der.
- **Hata:** Alert gösterilir; örneğin "Kontenjan dolu".
- **Başarı:** Alert gösterilir; örneğin "3 aday kabul edildi, 2 aday yedeğe alındı".

**Klavye ve erişilebilirlik**
- Her satırdaki düğme aday adını `aria-label` içinde taşır.
- Durum değişince `aria-live` bölgesi duyurur.

**Mobil**
- Tablo yatay kayar.
- Sayaç kartları ikişerli dizilir.

## SCR-22'ye ek
Aday kartındaki puan panelinin altında "Karar" bölümü yer alır. Düğmeler: "Kabul et" (birincil), "Yedeğe al" (ikincil) ve "Reddet" (tehlike). Ret onay kutusu ister.

## SCR-06 Davetiye kartı
- Durum `accepted` ise Lobi'de "Davetiye" HudCard'ı görünür. Kartta son onay tarihi ve kalan süre vardır, düğmeler "Katılıyorum" ve "Katılamıyorum"dur. "Katılamıyorum" onay kutusu ister.
- Evet yanıtında Dino zıplar ve "Katılımın onaylandı" yazar; aktivasyon e-postası hatırlatılır.
- Hayır yanıtında "Yerini sıradaki arkadaşına verdik. Teşekkürler!" yazar.
- Durum `waitlisted` ise "Yedek listesindesin · sıra N" yazar.
- Süre dolmuşsa kart kilitli görünür: "Onay süresi doldu".
