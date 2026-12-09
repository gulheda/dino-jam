# ADR-0003: Etkinlik bazlı rol ve merkezi can()
Tarih: 2026-12-08 · Durum: kabul edildi
## Bağlam
Bir kişi bir etkinlikte jüri, diğerinde organizatör olabilir. AT-06, AT-07, AT-14, AT-18 IDOR/BOLA önlemeyi test ediyor.
## Karar
`event_role_assignments(user_id, event_id, role)`; `event_id NULL` yalnızca admin için. Tüm yetki kararları `can(actor, action, resource)` fonksiyonunda; kaynak `eventId` ve `ownerId` taşır. Eylem → rol tablosu tek dosyada.
## Sonuçlar
+ Yetki matrisi koddan otomatik dokümante edilebilir. + Birim testi kolay.
− Her servis çağrısı aktörün rollerini yüklemeli (oturumda önbelleklenir).
## Değerlendirilen alternatifler
Global roller (etkinlik ayrımı yok — gereksinimi karşılamıyor), Postgres RLS (kurulumu ve test edilmesi zaman alır).
