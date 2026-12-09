---
name: ui-design
description: DINO JAM ekran tasarımı (agentic-sdlc-kit aşama 4 ve 9). Bir SCR ekranını (SCR-01…SCR-30) tasarlamak, çapa ekranları (SCR-01, 02, 07) çizmek, boş/yükleniyor/hata/başarı durumlarını belirlemek veya docs/design-manifest.json'u güncellemek için kullan.
---

# UI tasarımı

## Modlar

- **anchor:** SCR-01 Açılış, SCR-02 Harita, SCR-07 Oyuncu paneli. Tasarım sistemini bu üç ekranda doğrula.
- **feature:** Bir FEAT'in ekranları; `docs/features/FEAT-xx/ui-design.md`.

## Her ekran için yazılacaklar

1. SCR kimliği, yüzey (Vitrin / Lobi / Oyuncu / Usta / Jüri / Kontrol odası / Ana bilgisayar), konsept (A, B, C).
2. Bölgeler ve bileşenler (yalnızca `dino-design-system` bileşenleri).
3. Dört durum: yükleniyor (Dino koşar), boş (Dino etrafa bakar + ilk eylem), hata (Dino baş kaşır + tekrar dene), başarı (Dino zıplar + DinoToast).
4. Klavye akışı ve ekran okuyucu metinleri.
5. Mobil davranış (başvuru ve QR ekranları tek elle kullanılabilir).

## Manifest

`docs/design-manifest.json` içinde her ekran: `{ "id": "SCR-01", "title": "...", "source": "superdesign:<draft-id> | code", "route": "/", "status": "taslak|onaylı|kodlandı" }`. Superdesign kullanılmadıysa `source: "code"`.

Görsel üretim için `superdesign-workflow`; kodlama kuralları için `dino-design-system`.
