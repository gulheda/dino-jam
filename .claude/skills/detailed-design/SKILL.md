---
name: detailed-design
description: DINO JAM detaylı tasarım (agentic-sdlc-kit aşama 8). Bir özellik (FEAT-xx) kodlanmadan önce API/servis sözleşmelerini, şema değişikliklerini, yetki kurallarını ve görev listesini yazmak için kullan.
---

# Detaylı tasarım

## Çıktılar: `docs/features/FEAT-xx/`

### technical-design.md

1. Kapsam: FR ve AT kimlikleri.
2. Veri: yeni/değişen tablolar, kısıtlar (UNIQUE, CHECK, FK), indeksler.
3. Servis sözleşmeleri: `fonksiyon(girdi: ZodSchema) → çıktı | Hata türü`. Her biri için `can()` eylemi.
4. Route handler / server action listesi, HTTP durum kodları.
5. Eş zamanlılık: hangi işlem transaction + satır kilidi ister.
6. Dış servis etkileşimi ve kesinti davranışı.
7. Denetim kaydı yazılan olaylar.

### tasks.md

Sıralı, her biri bir commit'lik görevler: `- [ ] T1: şema + migrasyon`, `- [ ] T2: servis + birim test`, `- [ ] T3: AT-xx`, `- [ ] T4: ekran`. Görev tamamlanınca işaretlenir.
