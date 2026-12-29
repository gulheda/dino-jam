<div align="center">

<img src="docs/img/02-ana-sayfa.jpg" alt="DINO JAM ana sayfası: piksel çizimiyle Balıkesir kampüsü, Saat Kulesi ve Teknokent önünde Dino" width="820">

# 🦖 DINO JAM

**Balıkesir Üniversitesi Oyun Geliştirme Kampı + Game Jam platformu**<br>
Başvurudan arşive, bir kampın bütün yolculuğu tek bir piksel dünyada.

[![Canlı](https://img.shields.io/badge/canl%C4%B1-dino--jam.onrender.com-8CFF3F?style=for-the-badge&labelColor=0B1A3A)](https://dino-jam.onrender.com)
[![Testler](https://img.shields.io/badge/testler-317%20ge%C3%A7ti-2FD4E6?style=for-the-badge&labelColor=0B1A3A)](docs/test-report.md)
[![Kabul testleri](https://img.shields.io/badge/kabul%20testleri-24%2F24-2FD4E6?style=for-the-badge&labelColor=0B1A3A)](tests/acceptance/)

![Next.js](https://img.shields.io/badge/Next.js_16-000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232a?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL_%2F_PGlite-4169E1?logo=postgresql&logoColor=white)
![Drizzle](https://img.shields.io/badge/Drizzle_ORM-C5F74F?logo=drizzle&logoColor=black)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white)

[Canlı dene](#-canlı-dene) · [Ekranlar](#-ekranlar) · [Nasıl yapıldı?](#-nasıl-yapıldı) · [Mimari](#-mimari) · [Yerelde çalıştır](#-yerelde-çalıştır) · [Belgeler](#-belgeler)

</div>

---

## 🎮 Bir bakışta

Kampa başvuran öğrenci için DINO JAM bir oyun gibi ilerler: **PRESS START**'a basar, dört adımda "karakterini oluşturur", başvurusunu Lobi'den takip eder. Kabul edilince eğitimlere QR kodla yoklama verir, takımına katılır, GameJam'de oyununu yükler ve oyunu tarayıcıda herkesin oynayabileceği bir sayfaya kavuşur.

Organizatör için aynı dünya bir kontrol odasıdır: adayları AGNO'ya, GitHub aktivitesine ve kendi puanlarına göre sıralar, kontenjanı aşmadan kabul eder, eğitim programını, yoklamayı, eğitmen hakedişini, bütçeyi, jüriyi ve sertifikaları tek yerden yönetir. Etkinlik bitince her şey kendi temasıyla arşive geçer.

> Ödev metnindeki **27 maddenin** her biri bir özelliğe ve bir teste bağlı. Hangisinin nerede olduğu: [ödev uyum denetimi](docs/odev-uyum-denetimi.md) ve [SRS + izlenebilirlik matrisi](docs/srs.md).

## 🚀 Canlı dene

**https://dino-jam.onrender.com**

Site 15 dakika boşta kalınca uyur; ilk açılış yaklaşık 1 dakika sürebilir. Bütün hesaplarda parola `Dino2027demo`:

| Rol | E-posta | Ne görürsün? |
| --- | --- | --- |
| 🛡️ Yönetici | `admin@demo.dinojam.test` | Bütün etkinlikler, kullanıcılar, yıllar arası raporlar |
| 🎛️ Organizatör | `organizator@demo.dinojam.test` | Adaylar, kabul, eğitim, yoklama, hakediş, bütçe, jüri, sertifikalar |
| 🎓 Eğitmen | `egitmen@demo.dinojam.test` | Oturumlar, QR yoklama, materyal, soru-cevap, kendi hakedişi |
| ⚖️ Jüri | `juri@demo.dinojam.test` | Puanlama masası, kriterler, geri bildirim |
| 🕹️ Katılımcı | `katilimci@demo.dinojam.test` | Oyuncu paneli, eğitim, devam durumu, takım, teslim |

Giriş yaptıktan sonra üstteki **Karakter seç** menüsünden etkinlik ve rol değiştirebilirsin. Üç örnek etkinlik, kampın üç farklı anını gösteriyor:

| Etkinlik | Durum | Göz at |
| --- | --- | --- |
| **DINO JAM 2027** | Başvurular açık; Teknokent kamp + GameJam programı | Ana sayfa, `/basvuru`, organizatör → Adaylar |
| **DINO JAM 2026** | Eğitim kampı sürüyor: 13 katılımcı, 8 oturum, yoklama ve hakediş | Katılımcı veya eğitmen ile 2026'yı seç |
| **DINO JAM 2025** | Tamamlandı ve arşivde: 6 takım, 6 oyun, kazananlar | `/arsiv/dino-jam-2025`, `/oyunlar` |

Bütün kişiler ve veriler uydurmadır; öğrenci numaraları `9999` ile başlar.

## 🖼️ Ekranlar

| | |
| :---: | :---: |
| <img src="docs/img/01-davetiye.jpg" alt="Mum mühürlü zarftan çıkan davetiye kartı"> | <img src="docs/img/03-kamp-programi.jpg" alt="Ana sayfadaki kamp programı"> |
| **Açılış davetiyesi.** Mum mühürlü zarftan bir kart çıkar, kamera karta yaklaşır, kampüs açılır. Bir tuşla atlanır, hareket kapalıysa hiç oynamaz. | **Kamp programı.** Eğitimler, eğitmenler, saat ve yer; veriler veritabanından. |
| <img src="docs/img/04-basvuru.jpg" alt="Dört adımlı başvuru formu"> | <img src="docs/img/10-mobil-basvuru.jpg" alt="Mobilde başvuru formu" width="240"> |
| **Karakter oluştur.** Dört adımlı başvuru: kimlik, okul (AGNO, transkript), yetenekler, onay. | **Mobilde de tek elle.** Başvuru ve yoklama ekranları telefona göre tasarlandı. |
| <img src="docs/img/07-oyuncu-paneli.jpg" alt="Katılımcının oyuncu paneli"> | <img src="docs/img/08-aday-degerlendirme.jpg" alt="Organizatörün aday değerlendirme tablosu"> |
| **Oyuncu paneli.** Hangi "dünyada" olduğun, devam oranın, sıradaki görevin. | **Aday değerlendirme.** AGNO, öncelik puanı, GitHub aktivitesi, organizatör puanları, asil/yedek. |
| <img src="docs/img/09-yoklama.jpg" alt="Organizatörün yoklama ekranı"> | <img src="docs/img/06-arsiv.jpg" alt="2025 etkinlik arşivi"> |
| **Yoklama.** Süreli QR veya elle; %70 devam eşiğinin altındakiler işaretlenir. | **Arşiv ve Hall of Fame.** Her yıl kendi temasıyla kalıcı. |

Kaydırdıkça sayfanın dibine kadar zıplayan, sayfa değiştirince seninle gelen bir Dino da var. 🦖

## 🗺️ Bir öğrencinin yolculuğu

Etkinlik yedi "dünyadan" geçer; site hangi dünyada olunduğunu bilir ve her ekranı ona göre açar.

```mermaid
flowchart LR
  A["1-1 · Başvuru<br/>4 adımlı form, transkript"] --> B["1-2 · Seçim<br/>puan, öncelik, asil/yedek"]
  B --> C["2-1 · Eğitim kampı<br/>QR yoklama, materyal"]
  C --> D["2-2 · Takımlar<br/>yaratıcı girdiler, 2+1 takım"]
  D --> E["3-1 · GameJam<br/>gizli tema, devlog, destek"]
  E --> F["3-2 · Teslim ve jüri<br/>sürümlü teslim, puanlama"]
  F --> G["4 · Sonuçlar ve arşiv<br/>sertifika, Hall of Fame"]
```

## 🛠️ Nasıl yapıldı?

### 1. Önce kâğıt üstünde

Kod yazmadan önce iki kaynak vardı: ödev metni (27 madde + 100 puanlık tablo) ve [proje tasarım dokümanı](dino-jam-tasarim-dokumani.md). Tasarım dokümanı görsel dili etkinlik afişinden aldı: lacivert gökyüzü, turkuaz ve neon yeşil dijital yağmur, Saat Kulesi, BAÜN binası, Teknokent ve devre çizgili zemin. Üç konsept birleşti:

- **Kampüs Koşusu** (ziyaretçi): afiş 5 parallax katmana ayrıldı, Dino sahnede yaşıyor, etkinlik "dünyalar" hâlinde anlatılıyor.
- **Neon Arcade HUD** (giriş yapanlar): köşesi kesik neon kartlar, "envanter" menüsü, gerçek veriden ilerleme çubukları.
- **Rehber Dino:** boş ekranlarda, hatalarda ve ilk kullanımda yol gösteren maskot.

### 2. Adım adım bir yazılım yaşam döngüsü

Geliştirme [Claude Code](https://claude.com/claude-code) ile yapıldı; ödev yapay zekâ kullanımını serbest bırakıyor, sorumluluğu öğrenciye veriyor. İşin rastgele "kod üret" olmaması için depoda [`.claude/skills/`](.claude/skills/) altında **agentic-sdlc-kit** kuruldu: her aşamanın ne üreteceğini ve neyi kontrol edeceğini yazan 14 küçük talimat. Aşamaların durumu [`docs/pipeline-state.md`](docs/pipeline-state.md) dosyasında tutuldu, her oturum oradan devam etti.

```mermaid
flowchart TD
  R["1 · Gereksinimler<br/>27 madde → 79 FR, 24 kabul testi"] --> M["2 · Mimari<br/>katmanlar, 5 mimari karar kaydı"]
  M --> U["3 · UX temelleri<br/>tokens.json, 3 tema"]
  U --> S["4 · Çapa ekranlar<br/>açılış ve oyuncu paneli"]
  S --> P["5 · Planlama<br/>P1 / P2 / P3 dikey dilimler"]
  P --> K["6 · İskelet<br/>Next.js + Drizzle + CI"]
  K --> L
  subgraph L ["7–11 · Her özellik için döngü (FEAT-01 … FEAT-27)"]
    direction LR
    D1["detaylı tasarım"] --> D2["ekran tasarımı"] --> D3["önce test, sonra kod"] --> D4["bağımsız kabul denetimi"]
  end
  L --> V["12 · Tutarlılık<br/>FR ↔ FEAT ↔ test ↔ ekran"]
  V --> C["13 · Canlıya alma<br/>Render + PostgreSQL"]
```

Her özellik (FEAT) veritabanından ekrana kadar tek parça, bir "dikey dilim" olarak yapıldı ve aynı kurallardan geçti:

1. **Önce test.** Ödevin kritik kabul senaryoları (mükerrer başvuru, eşzamanlı son kontenjan, erken tema okuma, iptal belge…) `tests/acceptance/AT-xx-*.test.ts` olarak önce yazıldı, kırmızı görüldü, sonra kod yazıldı.
2. **Katman kuralı.** Sayfalar veritabanına dokunmaz; her iş kuralı servis katmanında, her servis fonksiyonu yetki kontrolü `can()` ile başlar.
3. **Tasarım sistemi.** Arayüzde sabit renk yok; renkler `tokens.json` → `npm run tokens` ile CSS değişkenine dönüşür. Böylece her etkinliğin kendi teması olabilir.
4. **Bitti demek için:** `npm run typecheck && npm test` geçecek, sonra tarayıcıda gerçek üretim derlemesiyle uçtan uca denenecek.

### 3. Ödevle tek tek karşılaştırma

Özellikler bitince ödev metni madde madde yeniden okundu ve eksikler [denetim belgesine](docs/odev-uyum-denetimi.md) yazıldı: AGNO ve kategori alanı, kategori kontenjanları, oyun künyesi, medya etiketleme, organizatör görevleri gibi. Bunlar FEAT-23 … FEAT-27 olarak kapatıldı. Ödevde olmayan bir özellik (piksel kampüs haritası) bu aşamada çıkarıldı.

### 4. Sayılarla

| | |
| --- | --- |
| 📋 Ödev maddesi → gereksinim | 27 → 79 fonksiyonel gereksinim |
| 🧩 Dikey dilim | 28 (FEAT-00 … FEAT-27) |
| ✅ Kabul testi | 24 / 24 geçiyor |
| 🧪 Test | 65 dosya, 317 test (birim, kabul, eşzamanlılık, güvenlik, performans) |
| 🗄️ Veritabanı | 65 tablo, 25 migrasyon |
| 🖥️ Sayfa | 59 (vitrin, lobi, oyuncu, usta, jüri, kontrol odası) |
| 🌿 Git | 70+ anlamlı commit, özellik dalları ve merge'ler, [sürüm notları](docs/surum-notlari.md) |

## 🏗️ Mimari

```mermaid
flowchart LR
  subgraph T [Tarayıcı]
    V["Vitrin ve paneller<br/>React 19"]
    O["HTML5 oyun<br/>sandbox iframe, ayrı origin"]
  end
  subgraph N [Next.js 16 sunucusu]
    A["src/app<br/>sayfalar, server actions, API"]
    S["src/server/services<br/>iş kuralı + can() + zod"]
    D["src/server/db<br/>Drizzle ORM"]
    J["İş kuyruğu<br/>GitHub, e-posta, hatırlatma"]
    F["Dosya deposu<br/>disk veya veritabanı"]
  end
  DB[("PostgreSQL<br/>yerelde PGlite")]
  GH["GitHub API"]
  V --> A --> S --> D --> DB
  S --> F
  S --> J --> GH
  O -. "çerez ve oturum yok" .-> A
```

| Karar | Neden |
| --- | --- |
| **Next.js + TypeScript, tek kod tabanı** | Sayfa, API ve iş kuralı aynı dilde ve aynı tiplerle; ayrı bir backend'i senkron tutma yükü yok. [ADR-0001](docs/adr/0001-nextjs-typescript-tek-kod-tabani.md) |
| **Drizzle + PostgreSQL, yerelde PGlite** | İlişkisel veri, gerçek kısıtlar ve transaction. PGlite sayesinde `npm run dev` kurulum gerektirmeden çalışır, testler bellek içi gerçek Postgres'te koşar. [ADR-0002](docs/adr/0002-drizzle-pglite.md) |
| **Etkinlik bazlı yetki** | Bir kişi bir etkinlikte jüri, diğerinde organizatör olabilir; yetki rol + etkinlik + kaynak sahipliğiyle sunucuda kontrol edilir. [ADR-0003](docs/adr/0003-etkinlik-bazli-yetki.md) |
| **Sürümlü, değişmez tema** | Yeni tema eski yılın arşivini bozmaz; her yıl kendi görünüşüyle kalır. [ADR-0004](docs/adr/0004-surumlu-degismez-tema.md) |
| **Soyut dosya deposu** | Aynı kod diske ya da veritabanına yazar; bulut depolamaya geçmek tek bir adaptör. [ADR-0005](docs/adr/0005-dosya-depolama.md) |

Ayrıntılar: [mimari](docs/architecture.md) · [ER diyagramı](docs/er-diagram.md) · [API](docs/api.md)

## 🔐 Güvenlik

- **Kimlik:** Argon2id parola özeti, sunucu tarafı oturum ve oturum iptali, süreli tek kullanımlık aktivasyon ve sıfırlama bağlantıları, başarısız girişe hız sınırı.
- **Yetki:** her servis `can()` ile başlar; başkasının transkriptine, puanına, ücretine ya da yetkisi olmayan etkinliğe erişim kabul testleriyle engellenir (AT-05 … AT-18).
- **Web:** parametreli sorgular, CSP ve nonce, güvenlik başlıkları, zod ile istemci + sunucu doğrulaması, kritik işlemlerde denetim kaydı.
- **Dosyalar:** PDF içerikten doğrulanır, güvenli rastgele adlar, kota ve saklama süresi; transkriptler yalnızca yetkiliye açılır, arşivde asla yayımlanmaz.
- **HTML5 oyunlar:** ayrı origin'den, `sandbox` iframe içinde, çerezsiz sunulur; kötü niyetli bir test oyunu ana sitenin çerezine ve sayfasına ulaşamadı (AT-23).
- **Veri:** geliştirme ve testlerde yalnızca sentetik veri; loglarda kişisel veri yok.

Tehdit analizi (STRIDE) ve kalan riskler: [tehdit modeli ve güvenlik raporu](docs/threat-model.md) · [yetki matrisi](docs/auth-matrix.md)

## 💻 Yerelde çalıştır

Gereken tek şey Node.js 20.9+ (CI'da 22) ve npm. Veritabanı kurmana gerek yok.

```bash
git clone https://github.com/gulheda/dino-jam.git
cd dino-jam
npm ci
npm run dev        # http://localhost:3000
```

`DATABASE_URL` yoksa uygulama `.data/pglite` altında kendi veritabanını açar, migrasyonları uygular ve demo verisini yükler. Yukarıdaki demo hesaplarıyla giriş yapabilirsin.

```bash
npm run typecheck  # TypeScript denetimi
npm test           # bütün testler (bellek içi PGlite)
npm run build      # üretim derlemesi
npm run db:demo -- --yes   # demo verisini yükle (var olanı atlar)
npm run load-test -- http://localhost:3000 100   # yük testi
```

<details>
<summary><b>Proje yapısı</b></summary>

| Dizin | İçerik |
| --- | --- |
| [`src/app/`](src/app/) | Sayfalar, server actions ve HTTP uçları |
| [`src/components/`](src/components/) | Piksel sahne, Dino, paneller ve ortak arayüz bileşenleri |
| [`src/server/services/`](src/server/services/) | İş kuralları ve yetki (`can()`) |
| [`src/server/db/`](src/server/db/) | Drizzle şeması, bağlantı ve demo verisi |
| [`drizzle/`](drizzle/) | Veritabanı migrasyonları |
| [`tests/acceptance/`](tests/acceptance/) | Ödevin 24 kritik kabul testi |
| [`tests/unit/`](tests/unit/) | Birim ve entegrasyon testleri |
| [`docs/`](docs/) | Teknik belgeler |
| [`.claude/skills/`](.claude/skills/) | Geliştirme sürecini yöneten agentic-sdlc-kit talimatları |

</details>

<details>
<summary><b>Canlıya alma (Render)</b></summary>

Depodaki [`render.yaml`](render.yaml) bir Render Blueprint'i: web servisi + PostgreSQL. Her `main` push'unda otomatik derlenir; açılışta migrasyonlar uygulanır ve demo verisi yalnızca eksikse yüklenir. Ücretsiz planda kalıcı disk olmadığı için dosyalar veritabanında tutulur (`FILE_STORE=db`). Ortam değişkenleri [`.env.example`](.env.example), yedekleme ve geri yükleme adımları [canlıya alma kılavuzunda](docs/deployment.md).

</details>

## 📚 Belgeler

| Konu | Belgeler |
| --- | --- |
| Proje ve tasarım | [Tasarım dokümanı](dino-jam-tasarim-dokumani.md) · [Tasarım sistemi](docs/design.md) · [Çapa ekranlar](docs/ui-anchor-screens.md) |
| Gereksinimler | [SRS ve izlenebilirlik matrisi](docs/srs.md) · [Uygulama planı](docs/implementation-plan.md) · [Ödev uyum denetimi](docs/odev-uyum-denetimi.md) |
| Mimari ve veri | [Mimari](docs/architecture.md) · [Mimari kararlar (ADR)](docs/adr/) · [ER diyagramı](docs/er-diagram.md) · [API](docs/api.md) |
| Güvenlik | [Yetki matrisi](docs/auth-matrix.md) · [Tehdit modeli ve güvenlik raporu](docs/threat-model.md) |
| Test ve teslim | [Test raporu](docs/test-report.md) · [Canlıya alma ve yedekleme](docs/deployment.md) · [Sürüm notları](docs/surum-notlari.md) · [Süreç durumu](docs/pipeline-state.md) |

## ⚠️ Bilinen sınırlılıklar

Bu bir dönem projesi prototipi; gerçek kullanıma geçerken tamamlanacak kısımlar açıkça işaretli:

- **E-posta gönderilmez.** Başvuru, kabul ve davetiye e-postaları kuyruğa yazılır ve panelde görünür; SMTP adaptörü eklenince gönderilir.
- **Ücretsiz sunucu.** Render ücretsiz planda site boşta uyur; ücretsiz veritabanının süre sınırı vardır.
- **GitHub katkı takvimi** profil sayfasından okunur; GitHub sayfa biçimini değiştirirse bu alan boş kalır, başvuru etkilenmez.

Tam liste: [canlıya alma kılavuzu, bilinen sınırlılıklar](docs/deployment.md).

---

<div align="center">
<sub>Balıkesir Üniversitesi · Bilgisayar Mühendisliği · İleri İnternet Programlama dönem projesi</sub><br>
<sub>🦖 Dino seni bekliyor: <a href="https://dino-jam.onrender.com">PRESS START</a></sub>
</div>
