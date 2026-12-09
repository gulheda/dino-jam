---
name: acceptance-verification
description: DINO JAM kabul doğrulama (agentic-sdlc-kit aşama 11). AT-01…AT-24 kabul testlerinin gerçekten var olduğunu, doğru davranışı test ettiğini ve geçtiğini bağımsız olarak denetlemek ve RTM'yi güncellemek için kullan.
---

# Kabul doğrulama

Bu aşama kodu yazan değil, denetleyen gözüyle yapılır.

## Adımlar

1. `tests/acceptance/AT-xx*.test.ts` dosyası var mı?
2. Test, tasarım dokümanındaki "beklenen davranış" cümlesini gerçekten ölçüyor mu? (Örn. AT-02 iki eş zamanlı işlemi `Promise.all` ile çalıştırmalı; tek işlemle test geçersizdir.)
3. Test mock yerine gerçek veritabanı (PGlite/Postgres) kullanıyor mu? Dış servisler (SMTP, GitHub) sahte adaptörle değiştirilebilir.
4. `npx vitest run tests/acceptance/AT-xx` çıktısını kaydet.
5. `docs/srs.md` RTM tablosunda test dosyası ve durum sütununu doldur (`geçti` / `başarısız` / `yok`).
6. Sonuçları `docs/test-report.md` içine tarihle ekle.

Başarısız veya eksik test varsa düzeltmeden "geçti" yazma; nedenini rapora yaz.
