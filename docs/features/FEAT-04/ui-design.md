# FEAT-04 · UI tasarımı

Tarih: 2026-12-09 · Skill: ui-design (feature) · Kaynak: code · Yüzey: Kontrol odası, Konsept B

## SCR-22 Aday değerlendirme `/yonetim/etkinlikler/[id]/adaylar`
- Üstte sayaçlar (HudCard): başvuru, değerlendirilen, kontenjan, yedek.
- Filtre çubuğu (GET form, JS gerektirmez): fakülte, sınıf, durum, "yalnızca öncelikli", sıralama.
- Liderlik tablosu: sıra (#1, #2… ilk üç neon), ad, bölüm · sınıf, öncelik rozetleri (`2-3. SINIF +10`, `ÖNCEKİ RET +5`), GitHub özeti (repo · son 1 yıl katkı, yoksa "—", hata varsa "alınamadı"), puan (değerlendirici sayısıyla), toplam, durum rozeti, "İncele".
- Sağ üstte "Asil/yedek listesi" önizlemesi ve "CSV indir (Excel)" düğmesi, "GitHub verilerini yenile".
- Boş: Dino look + "Henüz başvuru yok". Mobilde tablo yatay kaydırılır.

## Aday kartı `/adaylar/[appId]`
- Sol: kimlik ve okul bilgileri, motivasyon, dinamik yanıtlar, transkript indirme düğmesi, GitHub kartı (yaş, repo, son 1 yıl katkı ve aktif gün, diller; takipçi alınmaz).
- Sağ: "Senin puanın" formu — kriter başına 0–10 (`input type=number` + kaydırıcı yerine sayı; klavye dostu), ağırlık yazılı, canlı ağırlıklı puan; not alanı; kaydet. Diğer değerlendiricilerin puanları gösterilmez, yalnızca sayısı ve ortalama.
- Önceki/sonraki aday bağlantıları (sıralamaya göre).

## Manifest
SCR-22 → `/yonetim/etkinlikler/[id]/adaylar` kodlandı.
