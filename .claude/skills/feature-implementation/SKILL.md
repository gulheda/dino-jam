---
name: feature-implementation
description: DINO JAM özellik geliştirme (agentic-sdlc-kit aşama 10). tasks.md'deki görevleri sırayla kodlamak, ilgili kabul testlerini yazmak ve her görevde anlamlı commit atmak için kullan.
---

# Özellik geliştirme

## Döngü (her görev için)

1. `tasks.md`'den sıradaki görevi al.
2. Önce testi yaz (AT veya birim), kırmızı gör.
3. En küçük kodla yeşile çek. Katman kurallarına uy (`software-architecture`).
4. `npm run typecheck && npm test` geçmeden görevi bitmiş sayma.
5. Görevi işaretle; commit mesajı: `feat(FEAT-xx): <ne yaptı>` veya `test(AT-xx): ...`.

## Kod kuralları

- TypeScript strict; `any` yok.
- Girdi doğrulama Zod ile, şema `src/server/services/<modül>.schema.ts` içinde, istemci de aynı şemayı kullanır.
- Her servis fonksiyonu `can()` ile başlar; başarısızsa `ForbiddenError`.
- Kişisel veri (öğrenci no, telefon, transkript, ücret) loga yazılmaz.
- UI yalnızca `dino-design-system` bileşenleriyle; dört durum (yükleniyor/boş/hata/başarı) zorunlu.
- Sırf görünümle ilgili parçalar (animasyon, parallax) test edilmez.
