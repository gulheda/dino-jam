# FEAT-17 Yönetim paneli ve raporlar: teknik tasarım

## 1. Kapsam

- FR-19.1: başvuru, devam, hakediş, teslim, jüri ve bütçe raporları; etkinlik bazında ve yıllar arası; Excel/CSV/PDF dışa aktarma.
- Ekran: SCR-20, kontrol odası istatistikleri. İki yeri var:
  - etkinlik sekmesi "Raporlar" (`/yonetim/etkinlikler/[id]/raporlar`),
  - yıllar arası karşılaştırma (`/yonetim/raporlar`).
- Bütçe: sponsor ve gelir kalemleri FEAT-21 ile gelecek. Bu özellikte bütçe, gerçekleşen eğitmen hakediş giderinden oluşur (onaylı, ödenmiş, bekleyen).

## 2. Veri

Yeni tablo yok. Tüm sayılar mevcut tablolardan toplanır.

## 3. Servis sözleşmeleri (`src/server/services/reports.ts`)

- `eventReport(db, actor, eventId, now)`: `can(actor, "event.manage", { eventId })`, değilse `ForbiddenError`. Dönen bölümler:
  - `applications`: toplam, kontenjan, duruma / fakülteye / sınıfa göre sayılar;
  - `attendance`: oturum sayısı, biten oturum, eşik, ortalama devam, eşik altı katılımcı sayısı;
  - `payouts` (bütçe): toplam, ödenen, bekleyen (kuruş), onaylı ve bekleyen saat, eğitmen sayısı;
  - `submissions`: takım, teslim edilen ve yayındaki oyun;
  - `jury`: jüri sayısı, beklenen ve gönderilen puan formu, sonuç açıklandı mı.
- `crossYearReport(db, actor, now)`: yönetilen her etkinlik için aynı özet tek satırda; yıla göre azalan.
- `reportTables(report)` ve `crossYearTables(rows)`: dışa aktarım için başlıklı tablolar. Üç biçim de aynı tablolardan üretilir.

Raporda kişi düzeyinde satır yoktur (ad, e-posta, öğrenci no). Kişi düzeyindeki listeler mevcut sekmelerde kalır: aday listesi, yoklama, hakediş CSV'si.

## 4. Dışa aktarma

- CSV: UTF-8 BOM, `;` ayraç, CRLF; formül enjeksiyonuna karşı `csvCell`.
- Excel: bağımlılık eklemeden `fflate` ile en küçük geçerli `.xlsx` (OOXML).
  - Her tablo bir sayfa olur; sayılar sayı hücresi, metinler satır içi metin olarak yazılır.
  - Formül hücresi yazılmaz.
- PDF: bağımlılıksız elle yazılır. A4 dikey, Helvetica, Türkçe harf kodlaması sertifika PDF'iyle ortak; gerekirse çok sayfalı. Etkin içerik yoktur.
- Rotalar:
  - `GET /api/etkinlikler/[id]/rapor?format=csv|xlsx|pdf`
  - `GET /api/raporlar?format=csv|xlsx|pdf`
- Ortak kurallar:
  - giriş yoksa 401, yetki yoksa 403;
  - `Cache-Control: private, no-store`;
  - her dışa aktarma `report.exported` denetim kaydı yazar.

## 5. Eş zamanlılık / dış servis

Salt okuma. Dış servis yok.
