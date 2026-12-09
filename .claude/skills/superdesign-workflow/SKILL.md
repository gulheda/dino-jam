---
name: superdesign-workflow
description: DINO JAM için superdesign kullanım akışı. Tasarım sistemini superdesign tuvalinde kurmak, çapa ekranları (SCR-01, 02, 07) farklı modellerle varyant olarak çizmek, Dino sprite'ları ve parallax katmanları gibi görselleri üretmek, sonucu docs/design-manifest.json'a bağlamak için kullan.
---

# superdesign akışı

Asıl araç kurulu `superdesign` eklenti skill'idir (CLI: `npx --yes @superdesign/cli@latest`, oturum açmış bir superdesign hesabı gerekir). Bu skill yalnızca projeye özgü kuralları ekler.

## Kurallar

1. İlk çalıştırmada eklentinin `init` adımı `.superdesign/init/` üretir; tekrar etme, `resume.json` varsa onu kullan.
2. Tasarım sistemi girdisi her zaman `docs/design.md` + `tokens.json`. superdesign'dan çıkan renk ince ayarları önce `tokens.json`'a yazılır, sonra `npm run tokens`.
3. Çapa ekranlar için en az iki model ile varyant al, seçilen varyantı manifestte `source: "superdesign:<draft-id>"` olarak işaretle.
4. Görsel varlıklar (Dino pozları, parallax katmanları, harita karoları) `public/art/` altına; piksel sanatta yalnızca tam kat ölçek.
5. Dino'nun rengi değişmez (beyaz + lacivert kontür); bir dinozor koşu oyununun kopyası gibi görünen çıktılar reddedilir.

superdesign erişimi yoksa ekranlar doğrudan kodda `dino-design-system` bileşenleriyle tasarlanır ve manifestte `source: "code"` yazılır.
