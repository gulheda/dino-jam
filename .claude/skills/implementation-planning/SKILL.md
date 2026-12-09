---
name: implementation-planning
description: DINO JAM uygulama planı (agentic-sdlc-kit aşama 5). Modülleri P1/P2/P3 önceliğine göre dikey dilimlere (FEAT-xx) bölmek, walking skeleton'ı tanımlamak, sıradaki özelliği seçmek için kullan.
---

# Uygulama planlama

## Çıktı: `docs/implementation-plan.md`

- **Walking skeleton (FEAT-00):** tema tokenları, vitrin açılışı veritabanından okur, oturum + `can()` iskeleti, test altyapısı, CI.
- **Dikey dilim:** bir FEAT; şema + servis + ekran + AT testlerini birlikte içerir. Bir FEAT 1–2 günü geçmez.
- Her FEAT satırı: `FEAT-xx | ad | modüller | SCR | AT | öncelik | durum`.

## Sıralama kuralları

1. Kabul testine bağlı P1 modülleri önce (başvurudan jüriye çekirdek akış).
2. Bağımlılık sırası: kimlik → etkinlik/tema → başvuru → değerlendirme → kabul → kamp/yoklama → takım → jam → teslim → jüri.
3. P2 ve P3 en sonda ama "çalışır" durumda teslim edilir.
