# ADR-0004: Sürümlü ve değişmez etkinlik teması
Tarih: 2026-12-08 · Durum: kabul edildi
## Bağlam
Her yılın etkinliği kendi görünümünü korumalı; arşiv sayfaları eski temayla görünmeli (AT-20, FR-02.3, FR-18.1).
## Karar
`event_themes(event_id, version, tokens jsonb)` satırları yalnızca eklenir. Yayın, transaction içinde etkinlik satırını kilitleyip yeni sürüm ekler ve `events.current_theme_id`'yi günceller. Tema yalnızca token değerlerini ezer; bileşenler aynı kalır.
## Sonuçlar
+ Geri alma = önceki sürüme işaret etmek. + Arşiv bütünlüğü veritabanı düzeyinde.
− Tema geçmişi büyür (önemsiz boyut).
