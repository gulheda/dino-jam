---
name: software-architecture
description: DINO JAM mimari kararları (agentic-sdlc-kit aşama 2). Teknoloji seçimi, katman yapısı, veri modeli, güvenlik mimarisi ya da "neden X seçildi" sorusu geldiğinde; yeni bir ADR yazmak veya docs/architecture.md'yi güncellemek için kullan.
---

# Yazılım mimarisi

## Çıktılar

- `docs/architecture.md`: bağlam (C4 seviye 1), konteynerler (C4 seviye 2), katmanlar, veri modeli özeti, güvenlik mimarisi, hata yönetimi.
- `docs/adr/NNNN-baslik.md`: her önemli karar için bir ADR.

## ADR şablonu

```markdown
# ADR-NNNN: <karar>
Tarih: YYYY-MM-DD · Durum: kabul edildi | yerini aldı: ADR-xxxx
## Bağlam
## Karar
## Sonuçlar (+ / −)
## Değerlendirilen alternatifler
```

## Değişmez mimari kurallar

- Katmanlar: `src/app` (sunum, iş kuralı yok) → `src/server/services` (iş kuralı + yetki) → `src/server/db` (Drizzle şeması, transaction, kilit). Sunum katmanı veritabanına doğrudan erişmez.
- Yetki tek yerden: `src/server/auth/can.ts` içindeki `can(actor, action, resource)`. Her servis fonksiyonu ilk iş bunu çağırır.
- Kritik sayaçlar (kontenjan, oy, kabul) transaction + `SELECT … FOR UPDATE` ile.
- Değişmez kayıtlar: arşivlenmiş tema sürümü, onaylı hakediş. Düzeltme yeni kayıttır.
- Dış servisler (e-posta, GitHub) `src/server/infra/` adaptörleri arkasında; zaman aşımı + yeniden deneme + outbox.
- Hata sınıfları `src/server/errors.ts`; kullanıcıya güvenli mesaj, loga ayrıntı (kişisel veri maskeli).
