---
name: initial-deployment
description: DINO JAM canlıya alma (agentic-sdlc-kit aşama 13). HTTPS'li canlı ortam kurmak, ortam değişkenlerini ve gizli bilgileri yönetmek, yedekleme/geri yükleme yazmak, demo hesapları ve 3 örnek etkinliği yüklemek için kullan.
---

# İlk canlıya alma

## Kontrol listesi

- [ ] Platform seçimi ADR olarak yazıldı (açık soru: üniversite sunucusu / bulut).
- [ ] Yönetilen PostgreSQL; `DATABASE_URL` yalnızca platform gizli değişkeninde.
- [ ] `npm run build` + migrasyonlar deploy sırasında otomatik.
- [ ] HTTPS ve güvenlik başlıkları (HSTS, CSP, frame-ancestors) canlıda doğrulandı.
- [ ] HTML5 oyunlar için ayrı `play.` alt alanı.
- [ ] `npm run db:seed -- --demo`: her rol için demo hesap + 3 örnek etkinlik (başvuru açık, kamp/yarışma, arşiv).
- [ ] Günlük `pg_dump` yedeği ve geri yükleme adımları `docs/operations.md` içinde.
- [ ] `npm audit` ve OWASP ZAP baseline sonucu `docs/security-report.md` içinde.
- [ ] `.env` depoda yok; `.env.example` güncel.

Gizli bilgi asla commit edilmez, sohbet çıktısına da yazılmaz.
