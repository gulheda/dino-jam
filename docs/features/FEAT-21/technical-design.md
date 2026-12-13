# FEAT-21 Sponsor, bütçe ve envanter: teknik tasarım

## 1. Kapsam

- FR-17.1: sponsor, gelir/gider, eğitmen maliyeti, envanter ve ikram kaydı tutulur; maliyet raporu üretilir.
- FR-19.1: rapordaki Bütçe bölümü gelir, tüm gider kalemleri ve bakiyeyi içerir.
- Ekranlar:
  - SCR-28 `/yonetim/etkinlikler/[id]/butce` (Kontrol odası, Konsept B);
  - vitrinde sponsor şeridi (SCR-01 ve SCR-03 "sponsorlar").

## 2. Veri (migrasyon `0017_budget`)

Tutarlar kuruş (int) olarak tutulur. Para birimi tektir: TL.

- `sponsors`:
  - etkinlik, ad (≤ 80, etkinlikte benzersiz), seviye (`main|gold|silver|supporter`);
  - web adresi (yalnızca https), nakit katkı (kuruş, ≥ 0), ayni katkı açıklaması;
  - vitrinde gösterilsin mi, sıra.
- `budget_entries`:
  - etkinlik, tür (`income|expense`), kategori (sabit liste, `src/lib/budget.ts`), başlık, tutar (> 0), tarih;
  - isteğe bağlı sponsor, not, oluşturan.
- `inventory_items`:
  - etkinlik, ad, kategori (`equipment|catering|prize|stationery|other`), miktar (≥ 0), birim;
  - birim maliyet (boşsa bağış ya da elde var; gidere yazılmaz), isteğe bağlı sponsor;
  - sorumlu (görev dağılımı: etkinlik ekibinden biri), yer;
  - durum (`planned|ready|distributed`).
- `catering_plans`:
  - etkinlik, servis zamanı, öğün (`breakfast|lunch|dinner|snack`), kişi sayısı, kişi başı maliyet;
  - tedarikçi, isteğe bağlı sponsor (sponsor karşılıyorsa gidere yazılmaz), not.

## 3. Yetki

- Tüm işlemler `event.manage` ister (organizatör, admin).
- Arşivlenmiş etkinlik salt okunurdur: yazma denemesi `ConflictError` verir.
- Vitrin sponsor listesi yalnızca `isPublic` sponsorları ve yalnızca ad, seviye ve web adresini döner. Tutar vitrinde yer almaz.

## 4. Maliyet raporu (`budgetSummary`)

- Gelir = sponsor nakit katkıları + gelir kayıtları.
- Gider kalemleri:
  - elle girilen gider kayıtları, kategoriye göre;
  - ikram: kişi sayısı × kişi başı maliyet; sponsorlu öğünler hariç;
  - envanter alımları: miktar × birim maliyet; birim maliyeti boş ya da sponsorlu olanlar hariç;
  - eğitmen hakedişi: onaylı ve ödenmiş (FEAT-07).
- Gider kalemleri raporda kategori bazında birleşir (örn. "İkram" = elle girilen ikram + ikram planı).
- Bakiye = gelir − gider. Katılımcı başına maliyet = gider ÷ onaylanan katılımcı.
- Ayni destekler ayrıca listelenir: sponsorun ayni katkısı, sponsorlu envanter ve sponsorlu ikram.
- Bu toplamlar `eventReport.budget` içine eklenir:
  - etkinlik raporunda ve Excel/CSV/PDF dışa aktarmasında "Bütçe" ve "Maliyet kalemleri" tabloları;
  - yıllar arası raporda gelir ve gider sütunları.

## 5. Servis ve eylemler

- `budgetBoard(db, actor, eventId)`: sekmenin tüm verisi, özet dahil.
- `addSponsor`, `updateSponsor`, `deleteSponsor`.
- `addEntry`, `deleteEntry`.
- `addInventory`, `updateInventory` (durum, miktar, sorumlu), `deleteInventory`.
- `addCatering`, `deleteCatering`.
- `publicSponsors(db, eventId)`.
- Denetim kaydı: `budget.sponsor_*`, `budget.entry_*`, `budget.inventory_*`, `budget.catering_*`. Tutar logda yer almaz; yalnızca kimlik ve tür yazılır.
