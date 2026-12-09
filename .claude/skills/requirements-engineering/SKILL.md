---
name: requirements-engineering
description: DINO JAM gereksinim mühendisliği (agentic-sdlc-kit aşama 1). Ödev metnindeki 27 maddeyi FR/NFR kimlikli SRS'e çevirmek, kabul testlerini (AT-01…AT-24) gereksinimlere bağlamak, RTM (izlenebilirlik matrisi) güncellemek için kullan.
---

# Gereksinim mühendisliği

Girdi: `dino-jam-tasarim-dokumani.md` (modüller tablosu + 24 kabul testi). Mülakat yapma; ödev metni ve tasarım dokümanı yeterli kaynaktır. Belirsizlikleri `docs/srs.md` sonundaki "Açık sorular" listesine yaz.

## Kimlik kuralları

- `FR-<modül>.<sıra>` — örn. `FR-03.2` (modül 03 başvuru, 2. gereksinim). Modül numaraları tasarım dokümanındaki 01–20 ile aynıdır.
- `NFR-<alan>.<sıra>` — alanlar: `SEC` (güvenlik, 21–24), `UX` (25), `PERF`, `OPS` (27).
- `AT-xx` — tasarım dokümanındaki 24 kabul testi; numaralar değiştirilmez.
- `UC-xx` — kullanım senaryoları (yalnızca uçtan uca akışlar için, en fazla 8).

## Çıktı: `docs/srs.md`

1. Kapsam ve roller (7 rol, etkinlik bazlı yetki).
2. Modül başına FR listesi: tek cümlelik, test edilebilir ("Sistem … -meli/-malı"). Her FR'nin önceliği (P1/P2/P3) modülünden gelir.
3. NFR listesi.
4. RTM tablosu: `FR | AT | Test dosyası | Durum`. Test dosyası sütunu `acceptance-verification` tarafından doldurulur.

## Kalite kontrolü

- Her AT en az bir FR'ye bağlı mı?
- Her P1 modülünün en az bir FR'si var mı?
- "Yalnızca arayüz" gereksinimi yok: her FR gerçek veriye ve sunucu tarafı kurala dayanır.
