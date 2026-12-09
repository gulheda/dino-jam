# ADR-0005 · Dosya depolama arayüzü

Tarih: 2026-12-09 · Durum: kabul

Bağlam: Transkript gibi kişisel dosyalar yetkisiz kişilere açılmamalı (NFR-SEC.6, AT-06). Yerelde Docker'sız çalışma (ADR-0002) korunmalı.

Karar: `BlobStore { put, get, delete }` arayüzü. Yerel geliştirme `.data/files` (dosya adı = rastgele anahtar), testler bellek içi; üretimde S3 uyumlu özel kova (FEAT-22). Dosyalar hiçbir zaman doğrudan statik sunulmaz: her indirme `/api/dosyalar/[id]` üzerinden oturum + `can()` kontrolünden geçer; S3'te bu route kısa süreli imzalı bağlantıya yönlendirir.

Sonuç: + yetki kontrolü tek yerde, depolama değiştirilebilir. − Yerelde büyük dosyalar uygulama sunucusundan akar (kabul edilebilir: sınır 10 MB).
