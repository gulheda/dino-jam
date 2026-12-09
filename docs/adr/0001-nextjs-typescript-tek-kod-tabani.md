# ADR-0001: Next.js + TypeScript tek kod tabanı
Tarih: 2026-12-08 · Durum: kabul edildi
## Bağlam
Kısa geliştirme süresi; vitrin (SEO, hızlı ilk boyama) ve rol bazlı paneller aynı ekip tarafından yazılacak. Ödev TypeScript istiyor.
## Karar
Next.js 16 App Router, React 19, TypeScript strict. Server component + server action; ayrı bir API sunucusu yok. Dış istemci gerektiren uçlar için route handler.
## Sonuçlar
+ Tek dil, tek dağıtım, uçtan uca tip güvenliği. + Sunucu tarafı render vitrin için hızlı.
− Arka plan işleri için ayrı işçi süreci yine gerekir.
## Değerlendirilen alternatifler
Express + React SPA (iki proje, daha fazla tekrar), NestJS (kurulum maliyeti yüksek).
