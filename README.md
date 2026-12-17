<div align="center">
  <img src="public/art/scene-back.png" alt="Piksel çizimiyle Balıkesir Üniversitesi kampüsü" width="600">
  <h1>🦖 DINO JAM</h1>
  <p><strong>Balıkesir Üniversitesi Oyun Geliştirme Kampı ve Game Jam Platformu</strong></p>
  <p>Next.js 16 · React 19 · TypeScript · PostgreSQL / PGlite</p>
  <p><strong>Canlı:</strong> <a href="https://dino-jam.onrender.com">dino-jam.onrender.com</a></p>
  <p><a href="#hızlı-başlangıç">Hızlı başlangıç</a> · <a href="#demo-hesapları">Demo hesapları</a> · <a href="#belgeler">Belgeler</a></p>
</div>

DINO JAM, öğrencilerin kamp başvurusu yapıp ekipleriyle oyun geliştirebildiği, organizatörlerin ise kabul, eğitim, değerlendirme ve etkinlik operasyonlarını yönetebildiği bir web platformu. Ziyaretçiler piksel kampüs haritasından etkinliği keşfedebilir, yayımlanan oyunları tarayıcıda oynayabilir ve halkın favorisi için oy verebilir.

## Canlı sürüm

**https://dino-jam.onrender.com** adresinde yayında (Render, ücretsiz plan). Giriş için [demo hesaplarından](#demo-hesapları) birini kullanabilirsin.

> Site 15 dakika boşta kalınca uyur; ilk açılış yaklaşık 1 dakika sürebilir. Kurulum ayrıntıları: `docs/deployment.md` bölüm 9.

## Öne çıkan özellikler

| Alan | Özellikler |
| --- | --- |
| Başvuru ve kabul | Başvuru formu, aday değerlendirme, kontenjan yönetimi ve kabul takibi |
| Eğitim ve katılım | Eğitim takvimi, materyaller, QR kodla yoklama ve katılım takibi |
| Game Jam | Takım oluşturma, tema açıklama, HTML5 oyun teslimi ve oyun galerisi |
| Değerlendirme | Ağırlıklı jüri puanlaması, halk oylaması, sonuçlar ve etkinlik arşivi |
| Topluluk | Canlı medya duvarı, etiketler, görünürlük ayarları ve moderasyon |
| Etkinlik yönetimi | Etkinliğe göre yetkiler, duyurular, bütçe ve hakediş, raporlar ve doğrulanabilir PDF sertifikalar |

## Hızlı başlangıç

**Gereksinimler** · Node.js 20.9 veya üzeri (CI ortamında Node.js 22) ve npm.

```bash
git clone https://github.com/gulheda/dino-jam.git
cd dino-jam
npm ci
npm run dev
```

[http://localhost:3000](http://localhost:3000) adresini aç. `DATABASE_URL` tanımlı değilse uygulama `.data/pglite` altında yerel bir veritabanı oluşturur, migrasyonları uygular ve geliştirme ortamında örnek verileri yükler.

| Denemek istediğin ekran | Yerel adres |
| --- | --- |
| Piksel kampüs haritası | [/harita](http://localhost:3000/harita) |
| Oyun galerisi | [/oyunlar](http://localhost:3000/oyunlar) |
| Canlı medya duvarı | [/medya/canli](http://localhost:3000/medya/canli) |
| Etkinlik arşivi | [/arsiv](http://localhost:3000/arsiv) |

### Demo hesapları

[Giriş ekranında](http://localhost:3000/giris) aşağıdaki örnek hesaplardan birini kullan. Ortak yerel demo parolası `Dino2027demo`.

| Rol | E-posta |
| --- | --- |
| Yönetici | `admin@demo.dinojam.test` |
| Organizatör | `organizator@demo.dinojam.test` |
| Eğitmen | `egitmen@demo.dinojam.test` |
| Jüri | `juri@demo.dinojam.test` |
| Katılımcı | `katilimci@demo.dinojam.test` |

## Geliştirme ve üretim

```bash
npm run typecheck  # TypeScript denetimi
npm test           # Birim, kabul ve performans testleri
npm run build      # Üretim derlemesi
npm start          # Üretim derlemesini çalıştır
```

Uygulama Next.js App Router, React ve TypeScript kullanır. Veri katmanı Drizzle ORM ile çalışır. Testler Vitest ve bellek içi PGlite kullanır.

| Dizin | İçerik |
| --- | --- |
| [`src/app/`](src/app/) | Sayfalar, sunucu eylemleri ve HTTP uçları |
| [`src/components/`](src/components/) | Piksel kampüs, paneller ve ortak arayüz bileşenleri |
| [`src/server/`](src/server/) | İş kuralları, yetkilendirme, veri erişimi ve dosya işlemleri |
| [`drizzle/`](drizzle/) | Veritabanı migrasyonları |
| [`tests/`](tests/) | Birim, kabul ve performans testleri |

Üretim için PostgreSQL bağlantısını, kalıcı dosya dizinini, HTTPS adresini ve HTML5 oyunların sunulacağı ayrı origin’i yapılandır. Değişkenler [`.env.example`](.env.example) dosyasında, kurulum ve yedekleme adımları [canlıya alma kılavuzunda](docs/deployment.md) yer alıyor.

## Belgeler

| Konu | Bağlantılar |
| --- | --- |
| Proje ve tasarım | [Proje tasarım dokümanı](dino-jam-tasarim-dokumani.md) · [Tasarım sistemi](docs/design.md) · [Ekranlar](docs/ui-anchor-screens.md) |
| Mimari ve veri | [Mimari](docs/architecture.md) · [Mimari kararlar](docs/adr/) · [ER diyagramı](docs/er-diagram.md) · [API](docs/api.md) |
| Yetkilendirme | [Yetki matrisi](docs/auth-matrix.md) · [Tehdit modeli](docs/threat-model.md) |
| Gereksinimler ve doğrulama | [SRS ve RTM](docs/srs.md) · [Uygulama planı](docs/implementation-plan.md) · [Geliştirme durumu](docs/pipeline-state.md) · [Test raporu](docs/test-report.md) · [Ödev uyumu](docs/odev-uyum-denetimi.md) |
| Sürüm | [Sürüm notları](docs/surum-notlari.md) |
