# DINO JAM — Tasarım ve Proje Dokümanı

8 Aralık 2026

## Özet

DINO JAM, Balıkesir Üniversitesi'nin oyun geliştirme kampını ve Game Jam etkinliğini başvurudan arşive kadar yöneten web platformudur. Tasarımın merkezinde afişimizdeki piksel dinozor maskotu **Dino** durur. Dino, Saat Kulesi, BAÜN binası ve Balıkesir Teknokent önünde koşan bir rehber karakter olarak sitenin her yerinde kullanıcıya eşlik eder.

Seçilen tasarım konsepti **Hibrit (A + B + C)**'dir:

- **A. Kampüs Koşusu:** Herkese açık açılış sayfası. Afiş sahnesi parallax katmanlara bölünür, Dino kaydırdıkça zemindeki devre çizgisinde koşar ve etkinlik süreci bir oyun bölüm haritası olarak anlatılır.
- **B. Neon Arcade HUD:** Giriş yapılan uygulama içi paneller. Neon çapraz kesimli kartlar, XP/ilerleme barları, başarım bildirimleri ve rehber Dino'nun konuşma balonları.
- **C. Piksel Kampüs Haritası:** Tıklanabilir ve klavyeyle gezilebilir keşif ekranı. Saat Kulesi, BAÜN binası ve Teknokent birer modül kapısıdır.

Projenin kapsamı ödev metnindeki 27 maddedir: 20 fonksiyonel modül, mimari ve güvenlik (21–24), UI/UX ve test (25), 24 kritik kabul testi (26) ile Git, dokümantasyon ve canlıya alma (27). Geliştirme süresi kısa olduğu için test stratejisi bu 24 kabul testi ve onları destekleyen asgari birim testleriyle sınırlıdır. Tasarım ise puanlamada özgünlük ve tasarım bütünlüğü için en çok emek verilen alandır.

SDLC süreci boyunca **agentic-sdlc-kit** skill'leri (gereksinimden canlıya almaya kadar) ve ekran tasarımında **superdesign** skill'i kullanılacaktır. Hangi skill'in hangi aşamada devreye girdiği 10. bölümde yer alır.

## İlham analizi

İki örnek siteden kopyalama değil, yaklaşım alıyoruz: kashin.ink'ten maskotu rehber yapma ve oyunlaştırılmış enerji, clasic.me'den sakin piksel sahne ve küçük sürprizler. Görsel dilin kendisi tamamen afişimizden gelir.

| Kaynak | Öne çıkan tasarım kararı | DINO JAM'de karşılığı |
| --- | --- | --- |
| [kashin.ink](https://kashin.ink/) | Maskot (kedi) "YOUR GUIDE" etiketiyle sitenin rehberi | Dino "REHBERİN: DİNO" etiketiyle her panelde yol gösterir |
| [kashin.ink](https://kashin.ink/) | Çapraz kesilmiş paneller, kalın ve sıkışık italik başlıklar | Neon çapraz kesimli HUD kartları, büyük piksel başlıklar |
| [kashin.ink](https://kashin.ink/) | "Choose your vibe" tema seçici ve hareket aç/kapa düğmesi | "Gece Mavisi / Terminal Yeşili" tema seçici, "Hareket: AÇIK/KAPALI" |
| [kashin.ink](https://kashin.ink/) | "NOW PLAYING" numaralı iş listesi, PIXEL WORLD keşif sayfası | "ŞU AN OYNANIYOR" etkinlik şeridi, Piksel Kampüs Haritası |
| [clasic.me](https://clasic.me) | Ekranı kaplayan, sakin, detaylı piksel sahne; altında sade logo | Afiş sahnesi tam ekran açılış, altında DINO JAM logosu |
| [clasic.me](https://clasic.me) | İçerik yanında küçük piksel vinyetler (pencereden bakan hayvan) | Boş durumlar ve bilgi bloklarında küçük Dino vinyetleri |
| Afişimiz | Lacivert gökyüzü, turkuaz ve neon yeşil dijital yağmur, devre çizgili zemin | Renk paleti, arka plan dokuları ve "devre zemini" bileşeni |
| Afişimiz | Saat Kulesi, BAÜN binası, Teknokent | Parallax katmanları ve harita üzerindeki modül kapıları |

Kaçınılan şey: Dino maskotu bir dinozor koşu oyununu andırsa da tarayıcı oyunlarının birebir kopyası yapılmayacak. Dino'nun etkileşimleri (rehberlik, tepki animasyonları, haritada yürüme) bize özgü tasarlanacak.

## Tasarım konsepti: Hibrit

Üç konsept, kullanıcının sitede nerede olduğuna göre devreye girer: ziyaretçi A'yı, giriş yapan kullanıcı B'yi, keşfetmek isteyen herkes C'yi görür. Üçü aynı palet, aynı font ve aynı Dino'yu paylaştığı için tek bir oyun dünyası gibi algılanır.

### A. Kampüs Koşusu (herkese açık açılış)

- **Hero:** Afiş 5 parallax katmana ayrılır: 1) lacivert gökyüzü ve yıldız artıları, 2) turkuaz ve neon yeşil dijital yağmur, 3) Saat Kulesi ve BAÜN binası, 4) Teknokent ve ağaçlar, 5) devre çizgili zemin. Dino ortada, zeminde durur ve göz kırpar.
- **Kaydırma:** Kullanıcı aşağı kaydırdıkça katmanlar farklı hızlarda kayar, Dino zemin boyunca koşar. Altta clasic.me'deki gibi sade, büyük DINO JAM logosu ve "KAYDIR" ipucu durur.
- **Bölüm haritası:** Etkinlik süreci oyun bölümleri olarak anlatılır. Her bölüm bir kart, aktif bölüm neon yeşil yanar, Dino aktif bölümün üstünde durur:
  1. Dünya 1-1 Başvuru
  2. Dünya 1-2 Seçim ve kabul
  3. Dünya 2-1 Eğitim kampı
  4. Dünya 2-2 Yaratıcı girdiler ve takımlar
  5. Dünya 3-1 Game Jam
  6. Dünya 3-2 Teslim ve jüri
  7. Dünya 4 Sonuçlar ve arşiv ("Hall of Fame")
- **Geri sayım:** "PRESS START" düğmesi başvuru formuna gider. Üstünde piksel sayaçlı geri sayım (başvuru kapanışı veya tema açıklanışı) yer alır.
- **"ŞU AN OYNANIYOR" şeridi:** Aktif etkinlikler, son duyurular ve öne çıkan oyunlar yatay kayan bir şeritte listelenir.

### B. Neon Arcade HUD (giriş yapılmış paneller)

- **Kabuk:** Solda piksel ikonlu dikey menü ("envanter"), üstte HUD çubuğu: etkinlik adı, aktif aşama, bildirim zili, tema seçici, profil.
- **Kartlar:** Köşesi 45° kesilmiş (chamfer) koyu kartlar, 2 px neon kenarlık, hover'da hafif parlama. Tablolar ve formlar sade kalır, oyun dili çerçevede kullanılır.
- **Oyunlaştırma:** Katılımcı panelinde XP barı yerine gerçek veriler gösterilir: başvuru durumu, devam oranı, yaratıcı girdi tamamlanma, teslim durumu. Önemli olaylar (kabul, takım ataması, teslim) piksel "BAŞARIM AÇILDI" bildirimiyle kutlanır.
- **Rehber Dino:** Sağ altta küçük Dino, boş durumlarda, hata mesajlarında ve ilk kullanımda konuşma balonuyla ipucu verir. Kapatılabilir.
- **Tema seçici:** Etkinlik teması (modül 02) varsayılan, ek olarak "Gece Mavisi" (koyu) ve "Kâğıt" (açık) modları.

### C. Piksel Kampüs Haritası (keşif)

- Afişteki sahne yukarıdan bakışlı küçük bir kampüs haritasına çevrilir. Dino ok tuşları, WASD veya tıklama ile binadan binaya yürür.
- **Saat Kulesi:** Takvim, geri sayım ve duyurular.
- **BAÜN binası:** Eğitim programı, eğitmenler ve materyaller.
- **Teknokent:** Jam arenası, takımlar, oyun galerisi ve jüri sonuçları.
- **Park alanı:** Medya duvarı ve sosyal paylaşımlar.
- **Arşiv kapısı:** Geçmiş yılların etkinlikleri, her biri kendi temasıyla.
- Erişilebilirlik için haritanın yanında her zaman aynı bağlantıları içeren düz bir liste bulunur. Harita bir kısayoldur, tek yol değildir.

## Tasarım sistemi

Tasarım sistemi afişin paletinden türetilir ve `design.md` ile `tokens.json` (W3C DTCG) dosyalarında tek kaynak olarak tutulur. Etkinlik teması (modül 02) yalnızca token değerlerini değiştirir, bileşenleri değil. Böylece her yılın etkinliği kendi rengini ve kapağını taşırken site aynı bütünlüğü korur. Aşağıdaki hex değerleri afişten gözle seçilmiş başlangıç değerleridir, superdesign aşamasında ince ayar yapılacaktır.

### Renk tokenları

| Token | Değer | Afişteki kaynağı | Kullanım |
| --- | --- | --- | --- |
| `color.bg.night` | #0B1A3A | Gökyüzünün en koyu üst kısmı | Koyu tema zemini |
| `color.bg.sky` | #163A73 | Gökyüzü orta tonu | Kart zemini, hero gradyanı |
| `color.accent.cyan` | #2FD4E6 | Dijital yağmur, devre çizgileri | Bağlantılar, odak halkası, ikincil vurgu |
| `color.accent.neon` | #8CFF3F | Neon yeşil kodlar | Birincil eylem düğmesi, aktif durum, başarı |
| `color.mascot.white` | #F4F7FB | Dino'nun gövdesi | Başlık metni, Dino |
| `color.mascot.ink` | #0A1630 | Dino'nun piksel kontürü | Kontürler, piksel gölge |
| `color.brick` | #B8683A | Saat Kulesi tuğlası | Uyarı ve vurgu rozetleri |
| `color.maroon` | #8C2F3A | BAÜN binası çatısı | Hata ve kritik işlem |
| `color.grass` | #3FAF4A | Ağaçlar ve çimen | Onay, devam koşulu karşılandı |
| `color.paper` | #EEF3F8 | Afişin açık zeminli hali | Açık tema zemini |

Kontrast kuralı: metin ve zemin çiftleri WCAG AA'yı (normal metinde 4.5:1) sağlar. Neon yeşil ve turkuaz yalnızca koyu zeminde metin olarak kullanılır. Açık temada bunların koyulaştırılmış tonları (`-strong`) kullanılır.

### Tipografi

| Rol | Font | Boyut / kullanım |
| --- | --- | --- |
| Ekran başlığı (display) | Pixelify Sans | 40–72 px, yalnızca hero ve bölüm başlıkları |
| Etiket ve HUD | Silkscreen | 12–14 px, büyük harf, rozet, sayaç, menü etiketi |
| Gövde metni | Space Grotesk | 16 px taban, tablo ve formlar dahil tüm okuma metni |
| Sayısal ve kod | JetBrains Mono | Geri sayım, puan, belge numarası, QR kodu altı |

Piksel fontlar okuma metninde kullanılmaz. Türkçe karakter desteği (ğ, ş, ı, İ, ç, ö, ü) her font için geliştirme başında doğrulanır, eksik kalan font yedeğiyle değiştirilir.

### Izgara, aralık ve şekil

- 8 px piksel ızgarası: tüm boşluklar 4, 8, 16, 24, 32, 48, 64 px.
- 12 kolonlu ızgara, masaüstünde 1200 px içerik genişliği; mobilde tek kolon.
- Köşeler yuvarlak değil, 45° kesik (chamfer, 8 px). Gölgeler bulanık değil, 4 px kaydırılmış düz piksel gölge.
- Kenarlıklar 2 px. Odak halkası 3 px turkuaz ve her zaman görünür.

### Bileşenler

- **PixelButton:** Birincil (neon), ikincil (turkuaz kontür), tehlike (bordo). Basınca 2 px aşağı iner, "basılmış tuş" hissi verir.
- **HudCard:** Chamfer köşeli kart, başlık şeridi, isteğe bağlı durum rozeti.
- **StatusBadge:** Taslak, yayında, arşiv, bekliyor, onaylandı, ödendi gibi tüm durumlar için tek bileşen.
- **ProgressBar (XP):** Devam oranı, girdi tamamlanma, jüri ilerlemesi gibi gerçek verileri gösterir.
- **Countdown:** Piksel segmentli sayaç, sunucu saatine göre.
- **DataTable:** Sunucu tarafı sayfalama, filtre ve sıralama; boş, yükleniyor ve hata durumları hazır.
- **FormField:** Etiket, yardım metni, hata mesajı ve erişilebilir bağlantılar (`aria-describedby`).
- **FileDrop:** Tür ve boyut kontrolünü önceden gösterir, yükleme ilerlemesi verir.
- **DinoGuide ve DinoToast:** Konuşma balonu ve başarım bildirimi.
- **ConfirmDialog:** Kritik işlemler için "KONTROLÜ ONAYLA" diyaloğu, eylemin sonucunu açıkça yazar.
- **CircuitFloor ve PixelRain:** Afişten gelen dekoratif zemin ve arka plan katmanları.

### Durumlar

Her veri ekranı dört durumu tasarlar: yükleniyor (Dino koşar), boş (Dino etrafa bakar ve ilk eylemi önerir), hata (Dino başını kaşır, tekrar dene düğmesi), başarı (Dino zıplar ve bildirim çıkar).

### Hareket ve erişilebilirlik

- Animasyonlar 120–240 ms, adım adım (`steps()`) zamanlamayla piksel hissi verir.
- `prefers-reduced-motion` açıksa ve kullanıcı "Hareket: KAPALI" seçerse parallax, yağmur ve Dino animasyonları durur.
- Tüm etkileşimler klavyeyle yapılabilir. Harita ve canvas öğelerinin metin karşılığı vardır.
- Mobil öncelikli: başvuru formu ve QR yoklama ekranı mobilde tek elle kullanılabilir.

## Maskot Dino kullanım kılavuzu

Dino sitenin yüzüdür: her sayfada en az bir kez görünür, ama hiçbir zaman içeriğin önüne geçmez. Kaynak çizim afişin ortasındaki beyaz piksel dinozordur. Koyu lacivert piksel kontürü ve hafif turkuaz dış parıltısı korunur.

### Kimlik

- **Adı:** Dino. Etiketi: "REHBERİN: DİNO".
- **Kişilik:** Meraklı, cesaretlendirici, biraz sakar. Kısa ve samimi Türkçe konuşur ("Başvurun bende! Sonucu buradan takip edebilirsin.").
- **Boyutlar:** 16, 32, 64, 128 ve 256 px. Ölçekleme yalnızca tam katlarla yapılır (`image-rendering: pixelated`), bulanık ara boyut kullanılmaz.
- **Formatlar:** SVG (keskin kenarlı piksel yolları) ve PNG sprite sayfası. Animasyonlar CSS `steps()` ile sprite karelerinden oynatılır.

### Pozlar ve kullanıldığı yer

| Poz | Kare sayısı | Kullanıldığı yer |
| --- | --- | --- |
| Bekleme (göz kırpma) | 2 | Hero, sağ alt rehber |
| Koşu | 4 | Hero kaydırma, yükleniyor durumu, sayfa geçişi |
| Zıplama | 3 | Başarı bildirimi, başarım açıldı |
| Etrafa bakma | 2 | Boş durumlar ("Henüz takımın yok") |
| Baş kaşıma | 2 | Hata ve 404 sayfası |
| Harita yürüyüşü (4 yön) | 4 x 4 | Piksel Kampüs Haritası |
| Jüri şapkalı | 1 | Jüri paneli |
| Diploma tutan | 1 | Sertifika ve doğrulama sayfası |
| Kupa tutan | 1 | Sonuçlar ve Hall of Fame |

### Kurallar

- Hero'da Dino ekranın yatay ortasında ve en önde durur, afişteki kompozisyon bozulmaz.
- Panellerde Dino ekranın en fazla yüzde 10'unu kaplar ve kapatılabilir.
- Rengi değiştirilmez. Etkinlik teması ne olursa olsun Dino beyaz kalır, sadece dış parıltısı tema vurgusunu alır.
- Kritik işlem onaylarında ve güvenlik uyarılarında Dino şaka yapmaz, yalnızca açık ve net bir uyarı gösterilir.
- Etkinlik bazlı sürümler (ör. Dino'nun o yılın temasına göre şapka veya aksesuar takması) yapılabilir. Bunlar etkinlik temasına bağlı varlık olarak yüklenir, geçmiş temalar korunur.

## Bilgi mimarisi, roller ve ekran envanteri

Site iki yüzeyden oluşur: herkese açık vitrin (Konsept A ve C) ve rol bazlı paneller (Konsept B). Aynı kişi birden fazla role sahip olabilir. Bu durumda HUD çubuğundaki "rol değiştir" menüsü ile paneller arasında geçer. Yetkiler etkinlik bazlıdır, yani bir kişi bir etkinlikte jüri, başka bir etkinlikte organizatör olabilir.

### Roller

| Rol | Ana panel adı (oyun dili) | Gördüğü ana alanlar |
| --- | --- | --- |
| Ziyaretçi | Vitrin | Açılış, harita, arşiv, oyun galerisi, sertifika doğrulama |
| Başvuru sahibi | Lobi | Başvuru formu, başvuru durumu, kabul ve katılım onayı |
| Katılımcı | Oyuncu paneli | Eğitimler, yoklama, yaratıcı girdiler, takım, jam, teslim, sertifika |
| Eğitmen / yardımcı eğitmen | Usta paneli | Kendi eğitimleri, materyaller, sorular, yoklama, kendi hakedişi |
| Jüri | Jüri masası | Atanan oyunlar, puanlama, geri bildirim |
| Organizatör | Kontrol odası | Etkinliğin tüm modülleri, raporlar |
| Sistem yöneticisi | Ana bilgisayar | Kullanıcılar, roller, sistem ayarları, denetim kayıtları |

### Ekran envanteri

Ekran kimlikleri (SCR) agentic-sdlc-kit'in `ux-foundations` ve `ui-design` aşamalarında aynı numaralarla kullanılır.

| SCR | Ekran | Yüzey | Konsept | Modül |
| --- | --- | --- | --- | --- |
| SCR-01 | Açılış (hero, bölüm haritası, geri sayım) | Vitrin | A | 02, 14 |
| SCR-02 | Piksel Kampüs Haritası | Vitrin | C | 02, 18 |
| SCR-03 | Etkinlik sayfası (kurallar, SSS, sponsorlar, eğitmenler) | Vitrin | A | 02, 17 |
| SCR-04 | Giriş, şifre sıfırlama, aktivasyon | Vitrin | B | 01, 05, 22 |
| SCR-05 | Başvuru formu (adım adım, mobil) | Lobi | B | 03 |
| SCR-06 | Başvuru durumu ve katılım onayı | Lobi | B | 03, 05 |
| SCR-07 | Oyuncu paneli ana ekranı | Oyuncu | B | 06, 08, 09, 14 |
| SCR-08 | Eğitim takvimi ve eğitim detayı | Oyuncu, Usta | B | 06 |
| SCR-09 | QR yoklama (okut / göster) | Oyuncu, Usta | B | 08 |
| SCR-10 | Yaratıcı girdiler (kavram, renk seçici, cümle) | Oyuncu | B | 09 |
| SCR-11 | Takım üssü (üyeler, görevler, devlog, destek) | Oyuncu | B | 10, 11 |
| SCR-12 | Jam arenası (tema açılışı, geri sayım) | Oyuncu | A + B | 11 |
| SCR-13 | Oyun teslimi ve sürüm geçmişi | Oyuncu | B | 12 |
| SCR-14 | Oyun sayfası ve izole HTML5 oynatıcı | Vitrin | B | 12, 13 |
| SCR-15 | Jüri masası (puanlama formu) | Jüri | B | 13 |
| SCR-16 | Sonuçlar ve Hall of Fame | Vitrin | A | 13, 18 |
| SCR-17 | Medya duvarı ve canlı paylaşım ekranı | Vitrin, Oyuncu | B | 15 |
| SCR-18 | Sertifikalarım ve sertifika doğrulama | Oyuncu, Vitrin | B | 16 |
| SCR-19 | Arşiv listesi ve arşiv etkinlik sayfası | Vitrin | A + C | 18 |
| SCR-20 | Kontrol odası ana ekranı (istatistikler) | Organizatör | B | 19 |
| SCR-21 | Etkinlik ve tema editörü (ön izlemeli) | Organizatör | B | 02, 20 |
| SCR-22 | Aday değerlendirme ve sıralama | Organizatör | B | 04 |
| SCR-23 | Kabul ve davet yönetimi (e-posta durumu) | Organizatör | B | 05 |
| SCR-24 | Eğitim planlama ve hakediş | Organizatör, Usta | B | 06, 07 |
| SCR-25 | Takım oluşturucu (ön izleme, yeniden oluştur) | Organizatör | B | 10 |
| SCR-26 | Jüri ve kriter yönetimi | Organizatör | B | 13 |
| SCR-27 | Duyuru ve e-posta şablonları | Organizatör | B | 14 |
| SCR-28 | Sponsor, bütçe ve envanter | Organizatör | B | 17 |
| SCR-29 | Yapılandırma merkezi | Organizatör, Yönetici | B | 20 |
| SCR-30 | Kullanıcı, rol ve denetim kaydı | Yönetici | B | 01, 23 |

### Navigasyon

- Vitrin üst menüsü: Etkinlik, Harita, Oyunlar, Arşiv, Sertifika Doğrula, Giriş. Mobilde "INDEX" açılır menüsü.
- Panel kabuğu: solda rolün menüsü, üstte HUD çubuğu ve etkinlik seçici, mobilde alt sekme çubuğu.
- "İçeriğe atla" bağlantısı ve sayfa başlıkları her ekranda bulunur.

## Modüller ve ekranlar

Ödev metnindeki 20 fonksiyonel modülün tümü gerçek çalışan işlev olarak yapılacaktır. Puanlamada "yalnızca arayüzü hazırlanmış" özellikler sayılmadığı için tasarım dokunuşu her zaman gerçek bir veriye bağlanır. Öncelik sütunu, kısa sürede sıralamayı belirler: P1 kabul testlerine ve yüksek puanlı başlıklara doğrudan bağlı olanlardır.

| No | Modül | Temel işlevler (özet) | Tasarım dokunuşu | Ekranlar | Öncelik |
| --- | --- | --- | --- | --- | --- |
| 01 | Kullanıcı ve yetki | 8 rol, çoklu rol, etkinlik bazlı yetki, profil, aktif/pasif, şifre işlemleri | Rol değiştirme "karakter seç" menüsü | SCR-04, 30 | P1 |
| 02 | Etkinlik ve görsel tema | Taslak/yayın/arşiv, kopyalama, aşamalar, kontenjan, logo, renk, font, düzen, SSS, geri sayım, ön izleme | Tema editörü canlı ön izleme, temalar sürümlü saklanır | SCR-01, 03, 21 | P1 |
| 03 | Başvuru formu | Zorunlu ve isteğe bağlı alanlar, BAÜN e-posta doğrulaması, dinamik alanlar, mükerrer engel, transkript (10 MB) | 4 adımlı "karakter oluşturma" formu, ilerleme barı | SCR-05, 06 | P1 |
| 04 | Aday değerlendirme | Filtre, transkript inceleme, GitHub API, bağımsız puan, ağırlıklı kriterler, 2.-3. sınıf ve önceki ret önceliği, asil/yedek, dışa aktarma | Liderlik tablosu görünümlü sıralama | SCR-22 | P1 |
| 05 | Kabul ve katılım onayı | Otomatik hesap, geçici şifre veya süreli bağlantı, onay son tarihi, yedek daveti, e-posta durumu ve yeniden deneme | "Davetiye" kartı, kabulde başarım bildirimi | SCR-06, 23 | P1 |
| 06 | Eğitim kampı | Oturum planlama, çoklu eğitmen, takvim, değişiklik bildirimi, materyal, soru-cevap, değerlendirme | Takvim "görev listesi" gibi, materyaller "envanter" | SCR-08, 24 | P2 |
| 07 | Eğitmen ücretleri | Kişi ve eğitim bazlı tarife, gerçekleşen süre onayı, otomatik hesap, durumlar, düzeltme kaydı, rapor | Sade finans tablosu, oyun dili yok | SCR-24 | P1 |
| 08 | Yoklama | Manuel ve süreli QR, mükerrer engel, geç/mazeretli, devam koşulu ve oranı, uyarı, değişiklik geçmişi | QR ekranında geri sayan "can barı" | SCR-09 | P1 |
| 09 | Yaratıcı girdiler | 2 kavram, 2 renk, 1 cümle (yapılandırılabilir), son tarih, gizlilik | Piksel renk paleti seçici, girdiler "kilitli sandık" | SCR-10 | P2 |
| 10 | Takım oluşturma | Kurala uygun dengeli rastgele atama, ön izleme, yeniden oluşturma, gerekçeli manuel değişiklik, geçmiş | Atama animasyonu "kart dağıtma" | SCR-25, 11 | P1 |
| 11 | Game Jam süreci | Tema otomatik açıklama, geri sayım, süre uzatma, görevler, devlog, destek talebi, izleme | Tema açılışı tam ekran "LEVEL START" anı | SCR-12, 11 | P1 |
| 12 | Oyun teslim | Oyun kaydı, sürümler, son tarih kontrolü, kesinleştirme, yayın onayı, izole HTML5 oynatma | "Kaydet" yerine "SAVE GAME" slotları | SCR-13, 14 | P1 |
| 13 | Jüri değerlendirmesi | Dinamik kriter ve ağırlık, taslak, geri bildirim, eksik takibi, eşitlik kuralı, çoklu ödül, planlı açıklama, halkın favorisi | Sonuç açıklamasında kupa tutan Dino | SCR-15, 16, 26 | P1 |
| 14 | Duyuru ve bildirim | Rol ve etkinlik bazlı duyuru, planlı yayın, uygulama içi ve e-posta, okunma, şablonlar, hatırlatmalar | HUD zilinde piksel rozet | SCR-27, 07 | P2 |
| 15 | Medya ve sosyal | Fotoğraf/video, beğeni, yorum, etiket, şikayet, moderasyon, albüm, canlı duvar | Canlı duvar arcade ekranı görünümü | SCR-17 | P3 |
| 16 | Sertifika | Belge türleri, şablon, PDF, otomatik tanımlama, numara ve QR doğrulama, iptal | Diploma tutan Dino, piksel çerçeve | SCR-18 | P2 |
| 17 | Sponsor ve bütçe | Sponsor, bütçe, gelir/gider, eğitmen maliyeti, envanter, ikram, görev dağılımı, maliyet raporu | Sade tablolar ve grafikler | SCR-28 | P3 |
| 18 | Etkinlik arşivi | Kendi temasını koruyan kalıcı sayfa, oyunlar, kazananlar, medya, istatistik, yıl filtresi, gizli veri yok | Harita üzerinde "arşiv kapısı", yıllar "kayıtlı oyunlar" | SCR-19, 16 | P2 |
| 19 | Yönetim paneli | Başvuru, devam, hakediş, teslim, jüri, bütçe raporları, yıllar arası, Excel/CSV/PDF | HUD kartlarında KPI'lar, grafikler token renkleriyle | SCR-20 | P2 |
| 20 | Yapılandırma ilkesi | Kontenjan, öncelik, alanlar, takım kuralı, devam eşiği, girdiler, ücret, kriter, sertifika koşulu, tarih, tema | Tek "Ayarlar" merkezi, sekmeli | SCR-29 | P1 |

Öncelik açıklaması: P1 ilk teslim edilecek çekirdek akış (başvurudan jüriye) ve kabul testlerine bağlı modüller, P2 ikinci dalga, P3 süre kalırsa derinleştirilecek ama yine de çalışır durumda teslim edilecek modüllerdir.

## Teknik mimari, veritabanı ve güvenlik

Aşağıdaki teknoloji seçimleri başlangıç önerisidir. Kesin kararlar agentic-sdlc-kit'in `software-architecture` aşamasında ADR (mimari karar kaydı) olarak gerekçeleriyle yazılacaktır. Hedef, kısa sürede tek bir TypeScript kod tabanıyla çalışan, güvenli bir sistemdir.

### Önerilen teknoloji yığını

| Katman | Öneri | Gerekçe |
| --- | --- | --- |
| Dil | TypeScript (strict) | Ödev şartı, uçtan uca tip güvenliği |
| Web uygulaması | Next.js (App Router) + React | Vitrin ve paneller tek projede, sunucu tarafı render |
| Stil | CSS değişkenleri + Tailwind, tokens.json'dan üretilen tema | Etkinlik teması token değişimiyle uygulanır |
| Veritabanı | PostgreSQL | İlişkisel, kısıtlar, transaction, satır kilitleri |
| ORM ve migrasyon | Prisma | Tipli erişim, migrasyon ve seed |
| Doğrulama | Zod | İstemci ve sunucuda aynı şema |
| Arka plan işleri | pg-boss (PostgreSQL tabanlı kuyruk) | E-posta, PDF, GitHub çağrıları isteği bloklamaz |
| Dosya depolama | S3 uyumlu depolama, özel ve genel kova ayrı | İmzalı ve süreli bağlantılarla yetkili erişim |
| HTML5 oyunlar | Ayrı alan adı (ör. `play.` alt alanı) + `sandbox` iframe | Oturum ve verilerden izolasyon |
| Testler | Vitest (birim, entegrasyon), Playwright (uçtan uca) | Kabul testleri için yeterli, hızlı |
| Canlıya alma | Docker + HTTPS (yönetilen platform veya Caddy'li sunucu) | `initial-deployment` aşamasında kesinleşir |

### Katmanlar

- **Sunum:** Sayfalar ve bileşenler; iş kuralı içermez.
- **Uygulama servisleri:** Her modülün iş kuralları (`modules/application`, `modules/teams` gibi). Yetki kontrolü burada, sunucu tarafında yapılır.
- **Veri erişimi:** Prisma depoları; transaction ve kilitler burada.
- **Altyapı:** E-posta, depolama, kuyruk, GitHub API adaptörleri. Dış servis kesintisinde zaman aşımı, yeniden deneme ve "servis şu an yanıt vermiyor" durumu.
- **Merkezi hata yönetimi:** Tipli hata sınıfları, kullanıcıya güvenli mesaj, loglara ayrıntı (kişisel veri olmadan).

```mermaid
flowchart TB
    B["Tarayıcı (vitrin + paneller)"]
    subgraph APP["Next.js uygulaması (TypeScript)"]
        UI["Sunum: sayfalar, bileşenler, tema tokenları"]
        SVC["Uygulama servisleri: iş kuralları + yetki kontrolü"]
        DATA["Veri erişimi: Prisma, transaction, kilitler"]
        UI --> SVC --> DATA
    end
    PLAY["play. alt alanı: HTML5 oyun, sandbox iframe"]
    W["Arka plan işçisi (pg-boss)"]
    DB[("PostgreSQL")]
    S3[("S3 depolama (özel / genel)")]
    EXT["E-posta ve GitHub API"]
    B --> UI
    B --> PLAY
    DATA --> DB
    DATA --> S3
    SVC -- iş --> W
    W --> EXT
```

Uzun işler (e-posta, PDF, GitHub çağrıları) arka plan işçisine devredilir; dış servis kesilse de istek yanıt vermeye devam eder. Oyun dosyaları ana alan adında hiç çalışmaz.

### Veritabanı taslağı (ana varlıklar)

- **Kimlik:** `User`, `Role`, `EventRoleAssignment` (kullanıcı + etkinlik + rol), `Session`, `OneTimeToken`.
- **Etkinlik:** `Event`, `EventStage`, `EventTheme` (sürümlü, değişmez), `Setting` (anahtar-değer, etkinlik bazlı), `Sponsor`, `Faq`.
- **Başvuru:** `Faculty`, `Department`, `FormField`, `Application`, `ApplicationAnswer`, `FileObject`, `Criterion`, `Score`, `SelectionDecision`, `Invitation`, `EmailOutbox`.
- **Kamp:** `TrainingSession`, `TrainingInstructor`, `Material`, `Question`, `Answer`, `Feedback`, `RateCard`, `Payout`, `PayoutAdjustment`, `Attendance`, `QrToken`.
- **Jam:** `CreativeInputType`, `CreativeInput`, `Team`, `TeamMember`, `TeamGenerationRun`, `Task`, `Devlog`, `SupportTicket`, `Game`, `GameVersion`, `JuryAssignment`, `JuryScore`, `Award`, `PublicVote`.
- **Diğer:** `Announcement`, `Notification`, `MediaItem`, `Comment`, `Report`, `Certificate`, `BudgetEntry`, `InventoryItem`, `AuditLog`.

Veritabanı seviyesindeki kurallar: aynı etkinliğe aynı öğrenciden tek başvuru (`UNIQUE(event_id, student_no)`), oturum başına tek yoklama, jüri başına oyun başına tek puan, kişi başına tek halk oyu. Kontenjan, kabul ve oylama gibi kritik işlemler transaction içinde ve satır kilidi (`SELECT ... FOR UPDATE`) ile yapılır. Onaylanmış hakedişler ve arşivlenmiş temalar değiştirilmez, düzeltme yeni kayıt olarak eklenir.

### Güvenlik (OWASP ASVS esas alınarak)

| Alan | Kontrol |
| --- | --- |
| Kimlik ve oturum | Argon2id parola özeti, HttpOnly + Secure + SameSite çerezler, oturum iptali, tek kullanımlık ve süreli sıfırlama/aktivasyon, ilk girişte zorunlu şifre değişikliği |
| Hesap koruma | Başarısız girişlerde hız sınırı ve geçici kilit |
| Yetkilendirme | Her istekte sunucu tarafı rol + etkinlik + kaynak sahipliği kontrolü (IDOR/BOLA önleme), merkezi `can(user, action, resource)` fonksiyonu |
| Enjeksiyon ve XSS | Parametreli sorgular (Prisma), React'in otomatik kaçışı, kullanıcı HTML'i için temizleme, Content-Security-Policy |
| CSRF | SameSite çerez + durum değiştiren isteklerde CSRF belirteci |
| API | Zod ile doğrulama, hız sınırlama, güvenli hata mesajları |
| Başlıklar | HSTS, CSP, X-Content-Type-Options, Referrer-Policy, frame-ancestors |
| Dosyalar | Tür ve imza (magic byte) kontrolü, boyut sınırı, rastgele dosya adı, kota, özel kova, imzalı süreli bağlantı |
| HTML5 oyunlar | Ayrı alan adı, `sandbox="allow-scripts"` (allow-same-origin yok), ana sunucuda çalıştırılmaz |
| Gizli bilgiler | Ortam değişkenleri, `.env` depoda yok, gizli bilgi taraması, bağımlılık denetimi (`npm audit`) |
| Kişisel veri | Öğrenci no, telefon, transkript ve ücret yalnızca yetkiliye, loglarda maskeli, arşivde yayımlanmaz, sentetik demo verisi |
| Denetim | Kabul, puan, hakediş, yoklama düzeltmesi, rol değişikliği `AuditLog`'a yazılır |

Tehdit analizi STRIDE tablosu olarak `docs/threat-model.md` dosyasında, yetki matrisi `docs/auth-matrix.md` dosyasında teslim edilir.

## Minimum test planı

Test kapsamı bilinçli olarak dar tutulur: ödev metnindeki 24 kritik kabul testi otomatik olarak yazılır, bunlara ek olarak yalnızca iş kuralı hesapları için kısa birim testleri ve 3 uçtan uca akış eklenir. Amaç "Test ve performans" başlığındaki 10 puanı en az emekle almaktır. Her test sentetik veriyle, ayrı bir test veritabanında çalışır ve CI'da her push'ta koşar.

### 24 kritik kabul testi

| No | Beklenen davranış | Seviye | Modül |
| --- | --- | --- | --- |
| AT-01 | Aynı öğrencinin aynı etkinliğe ikinci başvurusu reddedilir | Entegrasyon | 03 |
| AT-02 | Son kontenjan için iki eş zamanlı kabul kotayı aşmaz | Entegrasyon (paralel) | 05 |
| AT-03 | Önceki yıl reddedilen aday tanınır ve önceliklendirilir | Birim + entegrasyon | 04 |
| AT-04 | E-posta hatasında kabul kaydı korunur ve tekrar gönderilir | Entegrasyon (sahte SMTP) | 05 |
| AT-05 | Geçici kimlik bilgisi ikinci kez kullanılamaz | Entegrasyon | 05, 22 |
| AT-06 | Başkasının transkriptine erişim reddedilir (403) | Entegrasyon | 24 |
| AT-07 | Yetkisiz etkinliğin verilerine erişim reddedilir | Entegrasyon | 01, 22 |
| AT-08 | Süresi dolmuş QR ile yoklama reddedilir | Entegrasyon | 08 |
| AT-09 | Aynı oturuma mükerrer yoklama reddedilir | Entegrasyon | 08 |
| AT-10 | Yetersiz tasarımcıda tutarsız takım üretilmez, hata açıklanır | Birim | 10 |
| AT-11 | Yarışma teması açıklanma zamanından önce API'den okunamaz | Entegrasyon | 11 |
| AT-12 | Takımdan ayrılan üyenin takım alanı yetkileri kaldırılır | Entegrasyon | 10 |
| AT-13 | Son tarihten sonra oyun teslimi ve değişikliği engellenir | Entegrasyon | 12 |
| AT-14 | Jüri başka jürinin puanını değiştiremez | Entegrasyon | 13 |
| AT-15 | Toplamı geçersiz kriter ağırlıkları reddedilir | Birim | 13 |
| AT-16 | Tarife değişince onaylı hakediş değişmez | Entegrasyon | 07 |
| AT-17 | Süre düzeltmesi denetim kaydına yazılır | Entegrasyon | 07 |
| AT-18 | Eğitmen başka kişinin ücretini okuyamaz | Entegrasyon | 07 |
| AT-19 | Zararlı veya izinsiz türde dosya reddedilir | Entegrasyon | 24 |
| AT-20 | Yeni görsel tema eski etkinliğin temasını etkilemez | Entegrasyon | 02, 18 |
| AT-21 | GitHub API kesintisinde başvuru ve değerlendirme çalışmaya devam eder | Entegrasyon (sahte servis) | 04 |
| AT-22 | İptal edilmiş belge doğrulamada geçersiz görünür | Entegrasyon | 16 |
| AT-23 | HTML5 oyun ana sitenin çerez ve verilerine erişemez | Uçtan uca (Playwright) | 12, 24 |
| AT-24 | Eş zamanlı halk oyları tutarlı kalır, mükerrer oy sayılmaz | Entegrasyon (paralel) | 13 |

### Ek asgari testler

- **Birim:** Aday puanı ve ağırlık hesabı, hakediş hesabı, devam oranı, takım dağıtım algoritması, jüri nihai puanı ve eşitlik kuralı.
- **Uçtan uca (3 akış):** 1) Başvuru gönder ve durumu gör, 2) Kabul, ilk giriş ve şifre değiştirme, 3) Takım olarak oyun teslim et ve jüri puanlasın.
- **Performans (ölçümlü, tek senaryo):** k6 veya autocannon ile 100 eş zamanlı başvuru gönderimi; yanıt süresi ve hata oranı test raporuna yazılır.
- **Güvenlik taraması:** `npm audit` ve canlı adrese OWASP ZAP baseline taraması bir kez; sonuç güvenlik raporuna eklenir.

Test edilmeyecekler: görsel animasyonlar, parallax, harita yürüyüşü ve sırf görünümle ilgili bileşenler. Bunlar superdesign ön izlemeleri ve elle kontrol ile doğrulanır.

## Skill kullanımı: agentic-sdlc-kit ve superdesign

Proje, yapay zekâ destekli geliştirmede iki skill paketiyle yürütülecektir: **agentic-sdlc-kit** yazılım yaşam döngüsünün tamamını (gereksinimden canlıya almaya) adım adım yönetir, **superdesign** ise tasarım sistemi ve ekran tasarımlarının üretildiği tasarım aracıdır. İki paket `ux-foundations` ve `ui-design` aşamalarında buluşur: superdesign'da üretilen ekranlar `docs/design-manifest.json` dosyasına SCR kimlikleriyle kaydedilir ve geliştirme bu dosyayı okur. Her skill'in çıktısı depoda `docs/` altında tutulur, böylece dokümantasyon puanı (README, mimari, ER, yetki matrisi, test raporu) sürecin kendisinden çıkar.

### Aşama aşama kullanım

| Sıra | Aşama | Skill | Bu projede ne yapacak | Çıktı |
| --- | --- | --- | --- | --- |
| 1 | Gereksinimler | agentic-sdlc-kit: `requirements-engineering` | Ödev metnindeki 27 maddeyi FR/NFR kimlikli SRS'e çevirir; 24 kabul testini kabul kriteri olarak bağlar | `docs/srs.md`, `docs/use-cases.md`, RTM |
| 2 | Mimari | agentic-sdlc-kit: `software-architecture` | Teknoloji yığınını ADR olarak kesinleştirir, C4 diyagramları ve kavramsal veri modeli | `docs/architecture.md`, ADR'ler |
| 3 | UX temelleri | agentic-sdlc-kit: `ux-foundations` + **superdesign** | "Referans görselden çıkar" modu: afiş ve bu dokümanın tasarım sistemi girdi olur; superdesign'da tasarım sistemi kurulur ve tokenlar çıkarılır | `docs/ux-foundations.md`, `docs/design.md`, `tokens.json` |
| 4 | Çapa ekranlar | agentic-sdlc-kit: `ui-design` (anchor modu) + **superdesign** | SCR-01 Açılış, SCR-02 Harita ve SCR-07 Oyuncu paneli superdesign'da birkaç modelle varyant olarak çizilir, en iyisi seçilir; tasarım sistemi bu üç ekranda doğrulanır | `docs/design-manifest.json` |
| 5 | Planlama | agentic-sdlc-kit: `implementation-planning` | Modül önceliklerine (P1, P2, P3) göre dikey dilimler ve walking skeleton | `docs/implementation-plan.md` |
| 6 | İskelet | agentic-sdlc-kit: `project-scaffolding` | Next.js + Prisma + PostgreSQL iskeleti, tokens.json bağlı tema, CI ve test alt yapısı | Çalışan iskelet depo |
| 7 | Özellik döngüsü | agentic-sdlc-kit: `sdlc-orchestrator` | Her özellik için aşağıdaki 8–11. adımları sırayla çalıştırır | Akış durumu |
| 8 | Detaylı tasarım | agentic-sdlc-kit: `detailed-design` | API sözleşmeleri, migrasyonlar, görev listesi | `technical-design.md`, `tasks.md` |
| 9 | Ekran tasarımı | agentic-sdlc-kit: `ui-design` (özellik modu) + **superdesign** | Özelliğin SCR ekranları superdesign tuvalinde design.md'ye uygun çizilir, boş/yükleniyor/hata durumları dahil | `ui-design.md`, manifest güncellemesi |
| 10 | Geliştirme | agentic-sdlc-kit: `feature-implementation` | Görev görev kod, ilgili kabul testleri, her görevde anlamlı commit | Kod + testler |
| 11 | Kabul doğrulama | agentic-sdlc-kit: `acceptance-verification` | AT-01…AT-24'ün gerçekten geçtiğini bağımsız denetler, RTM'ye test referansı yazar | Kabul raporu |
| 12 | Tutarlılık kontrolü | agentic-sdlc-kit: `pipeline-verify` | Dokümanlar arası kimliklerin (FR, SCR, FEAT) tutarlılığını ve kapsanmayan gereksinimleri raporlar | Durum panosu |
| 13 | Canlıya alma | agentic-sdlc-kit: `initial-deployment` | HTTPS'li canlı ortam, gizli bilgi yönetimi, yedekleme, demo hesaplar ve 3 örnek etkinlik | Canlı URL |

### superdesign ile üretilecek tasarım varlıkları

- Tasarım sistemi: renk, tipografi ve bileşen kütüphanesi (PixelButton, HudCard, Countdown vb.).
- 30 ekranın tasarımı; önce 3 çapa ekran, sonra özellik sırasına göre diğerleri.
- Aynı ekran için farklı modellerle varyant karşılaştırması (özellikle SCR-01 ve SCR-02).
- Destekleyici görseller: parallax katmanları, harita karoları, Dino poz sprite'ları ve sosyal medya duyuru görselleri.
- Final sunumu için tasarım vitrin sunumu.

Kısa süre kuralı: süreçteki hiçbir aşama atlanmaz ama her biri hafif tutulur. Gereksinim mülakatı ödev metniyle sınırlı kalır, testler yalnızca 9. bölümdeki plan kadardır.

## Yol haritası, teslimler ve açık sorular

Teslim tarihi henüz bilinmediği için yol haritası tarihsiz aşamalar olarak verilmiştir. Tarih netleşince her aşamaya süre atanır.

### Aşamalar

1. **Tasarım temeli:** SRS, mimari, superdesign'da tasarım sistemi ve 3 çapa ekran (SCR-01, 02, 07). Dino sprite'ları ve parallax katmanları hazırlanır.
2. **İskelet ve canlı ortam:** Proje iskeleti, kimlik doğrulama, yetki altyapısı, ilk deploy. Canlı HTTPS adresi erken alınır.
3. **P1 çekirdek akış:** Etkinlik ve tema, başvuru, değerlendirme, kabul, yoklama, hakediş, takım, jam, teslim, jüri, yapılandırma. Kabul testleri bu aşamada yazılır.
4. **P2 ve P3 modülleri:** Eğitim kampı, yaratıcı girdiler, bildirim, sertifika, arşiv, yönetim paneli, ardından medya ve bütçe.
5. **Cila ve teslim:** Harita (Konsept C), animasyonlar, erişilebilirlik kontrolü, performans testi, güvenlik taraması, 3 örnek etkinlik ve demo hesaplar, raporlar.

### Teslim listesi

- [ ] Canlı HTTPS URL
- [ ] GitHub deposu (anlamlı commit geçmişi, branch/merge, sürüm notları, gizli bilgi yok)
- [ ] README ve kurulum/deploy rehberi
- [ ] Mimari dokümanı ve ER diyagramı
- [ ] Yetki matrisi
- [ ] API dokümantasyonu
- [ ] Tehdit analizi ve güvenlik raporu
- [ ] Test raporu (24 kabul testi + performans ölçümü)
- [ ] Yedekleme ve geri yükleme açıklaması, bilinen sınırlılıklar
- [ ] Demo rol hesapları (her rol için bir hesap)
- [ ] En az 3 örnek etkinlik: başvurusu açık, eğitim veya yarışma aşamasında, tamamlanmış ve arşivlenmiş
- [ ] Bu tasarım dokümanı ve superdesign tasarım dosyaları

### Bireysel savunmaya hazırlık

Savunmada mimari, veri modeli ve güvenlik açıklaması ile canlı kod değişikliği isteniyor (10 puan). agentic-sdlc-kit'in ürettiği ADR'ler, ER diyagramı ve yetki matrisi bu sunumun ana kaynağıdır. Canlı değişiklik için yapılandırma merkezi (modül 20) iyi bir gösterim alanıdır.

### Açık sorular

- Teslim tarihi nedir?
- Proje bireysel mi, takım halinde mi yapılıyor? Takımsa kişi sayısı kaç?
- Canlıya alma için kullanılacak sunucu veya platform belli mi (üniversite sunucusu, ücretsiz bulut, kişisel alan adı)?
- Afişin kaynak dosyası (katmanlı PSD veya yüksek çözünürlüklü PNG) var mı? Parallax katmanları için gerekir.
- "DINO JAM" çalışma adı kalacak mı, yoksa etkinliğin resmi bir adı var mı?
