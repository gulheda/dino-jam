# Test Raporu

## Canlı ortamda rol kontrolü (2026-12-26)

- https://dino-jam.onrender.com üzerinde beş demo hesabın (katılımcı, eğitmen, jüri, organizatör, admin) hepsiyle giriş yapıldı; her panel ve panelden açılan tüm sayfalar gezildi. Yalnızca okuma yapıldı, form gönderilmedi.
- Organizatör: 2027 etkinliğinin 18 yönetim sekmesi ve 11 ayar sekmesi. Admin: kullanıcılar, raporlar ve üç etkinliğin (yayında, taslak, arşiv) 18'er sekmesi, toplam 57 sayfa.
- Sonuç: hata sayfası, 404, kırık görsel ve konsol hatası yok.
- Düzeltilen: giriş yapılmışken üst menüde "Giriş" görünüyordu; artık "Panel" görünüyor.

## SCR-01 Davetiyeli açılışa dönüş ve canlı adres (2026-12-17)

- Açılış yeniden mum mühürlü zarf ve varaklı davetiye kartı (`InviteIntro`, `219861a` sürümü); açılınca piksel sahne katman katman kurulur. Neon zarf ve piksel küp logo açılışları kaldırıldı. Tek açılış oynar; ana sayfa her yüklendiğinde bir kez, site içi gezinmede tekrar etmez.
- Tarayıcı (`next start`, 1440×900): mühür kırılıp zarf açılıyor, kart öne geliyor, yaklaşık 9 saniyede ana ekrana geçiyor; gezinip dönünce tekrar oynamıyor; konsol hatası yok.
- Canlı: https://dino-jam.onrender.com, `/api/health` 200.
- Açılış sayfası son kontrol (1440×900 ve 390×844):
  - mühür kırılır, sertifika kartı çıkar, kamera karta yaklaşıp ana sayfa açılır (~9 sn);
  - tuşla atlanıyor; hareket kapalıyken açılış hiç oynamıyor;
  - sayfadaki tüm iç bağlantılar ve çapa bağlantıları çalışıyor; PRESS START → `/basvuru`;
  - tema seçici (gece, terminal, kâğıt) ve hareket düğmesi çalışıyor;
  - geri sayım saniye saniye ilerliyor; rehber Dino kapanıyor ve kapalı kalıyor;
  - mobilde yatay taşma yok; konsol hatası yok.

## FEAT-27 Belge şablonu, çalışma alanı ve ekip görevleri, depolama kotası ve saklama süresi (2026-12-15)

Ödev metni madde 16, 17 ve 24 (bkz. `docs/odev-uyum-denetimi.md`).

- **Birim testleri** (`tests/unit/operations.test.ts`, 5 test):
  - Belge şablonu:
    - bilinmeyen yer tutucu reddediliyor;
    - şablon metni tanımlama anında belgeye yazılıyor; şablon sonradan değişse de belge değişmiyor;
    - ön izleme PDF üretiyor ve yalnızca yöneticiye açık.
  - Çalışma alanı:
    - katılımcı alan ekleyemiyor; kapasite 0 ve aynı ad reddediliyor; kapasite boş bırakılabiliyor;
    - dolu alana atama reddediliyor ("Lab 1 dolu");
    - otomatik yerleştirme boş kapasiteye dağıtıyor ve yer kalmayan takım sayısını dönüyor;
    - alan silinince takımlar boşa çıkıyor.
  - Ekip görevi:
    - katılımcıya atanamıyor; eğitmen görev ekleyemiyor;
    - son tarih Türkiye saatiyle okunuyor;
    - durumu yalnızca atanan kişi ya da organizatör değiştiriyor;
    - "Görevlerim" yalnızca atanan kişiye görünüyor; pano yalnızca yöneticiye açık.
  - Kota:
    - 10 MB altı kota reddediliyor;
    - kişi başı medya kotası dolunca yükleme reddediliyor, başka kişi etkilenmiyor;
    - takım oyun kotası dolunca görsel yükleme reddediliyor.
  - Saklama süresi:
    - süre dolmadan bir şey silinmiyor;
    - süre dolunca transkript bağlantısı, dosya satırı ve dosyanın kendisi, reddedilen medya siliniyor;
    - denetim kaydında yalnızca `{transcripts, media}` sayıları var, ad yok;
    - ikinci çalıştırma bir şey silmiyor.
- Ayrıca `tests/unit/certificates.test.ts` içinde doğrulama yanıtı alan listesine `body` eklendi; bu metin zaten belgenin üzerinde yazıyor.
- **Bulunan hata:** boş gönderilen kapasite alanı İngilizce bir doğrulama hatası veriyordu. İsteğe bağlı sayı alanları düzeltildi.
- **Tarayıcı** (`next start`, demo verisi):
  - Operasyon sekmesi:
    - ilk açılışta boş durum gösteriliyor;
    - alan eklendi, takım yerleştirildi ("1/1"), jüri üyesine görev eklendi;
    - atanacak kişi listesinde yalnızca ekip var;
    - depolama kullanımı ve politika kartı görünüyor; `/veri-politikasi` bağlantısı var.
  - Ayarlar:
    - `{ad}` yer tutucusu alan hatasıyla reddedildi; geçerli şablon kaydedildi;
    - ön izleme 200 `application/pdf` döndü; anonim kullanıcıya 401;
    - depolama sekmesinde 5 MB "En az 10." hatası verdi.
  - Jüri panelinde "Görevlerim" kartı çıktı; "Sürüyor" düğmesi durumu güncelledi.
  - Katılımcının takım üssünde "Çalışma alanı: Lab E2E · 2. kat" yazıyor.
  - `/veri-politikasi` anonim kullanıcıya açık.
  - Masaüstü ve mobilde (390 px) taşma yok; konsol hatası yok.
- **Tam takım:** 61 dosya / 310 test geçti. `npm run typecheck` temiz. `next build` başarılı.

## FEAT-26 Medya görünürlüğü, kişi ve takım etiketleri (2026-12-15)

Ödev metni madde 15 (bkz. `docs/odev-uyum-denetimi.md`).

- **Birim testleri** (`tests/unit/media-visibility.test.ts`, 6 test):
  - Etiket kuralları:
    - başka etkinliğin kişisi ve takımı ile geçersiz görünürlük reddediliyor;
    - etiket seçenekleri yalnızca üyeye ve yalnızca bu etkinlikten.
  - Etkinliğe özel kare:
    - onaydan sonra üye görüyor; anonim ve yabancı duvarda görmüyor, ayrıntı ve dosyada 404;
    - canlı duvarda, arşivde ve önbellekte yer almıyor;
    - moderasyon kuyruğunda görünürlüğü yazıyor.
  - Etiket görünürlüğü ve süzgeçler:
    - takım etiketi herkese görünüyor; kişi etiketi yalnızca üyeye ve kısaltılmış adla;
    - takım ve "etiketlendiklerim" süzgeçleri çalışıyor;
    - üye olmayan süzgeç kullansa da etkinliğe özel kareyi göremiyor.
  - Etiketlenen kişi etiketini kaldırıyor, başkası kaldıramıyor; denetim kaydı yazılıyor.
  - Görünürlüğü yalnızca paylaşan ya da moderatör değiştiriyor; herkese açılınca anonim duvara geçiyor; denetim kaydında önceki ve yeni değer var.
  - Arşiv sayfası etkinliğe özel kareyi göstermiyor.
- **Tarayıcı** (`next start`, demo verisi):
  - Paylaşım formu varsayılan olarak "etkinliğe özel" geliyor; takım ve kişi seçicileri var.
  - Takım ve kişi etiketli kare yüklendi; organizatör kuyruğunda "Yalnızca etkinlik üyeleri" yazıyor ve onaylandı.
  - Anonim duvarda kare yok. Üyede "ETKİNLİĞE ÖZEL" rozetiyle görünüyor; takım ve "Etiketlendiklerim" çipleri var.
  - Ayrıntıda takım ve kısaltılmış kişi etiketi var.
  - "Herkese açık" yapılınca anonim duvarda göründü.
  - Mobil (390 px) taşma yok. Konsol hatası yok.
- Tam takım: 60 dosya / 305 test geçti (yük altında ilk koşuda üç dosyanın kurulumu zaman aşımına uğradı, tek başına ve yeniden koşuda geçti). `npm run typecheck` temiz. `next build` başarılı.

## FEAT-25 Oyun kaydı ayrıntıları (2026-12-14)

Ödev metni madde 12 (bkz. `docs/odev-uyum-denetimi.md`).

- **Birim testleri** (`tests/unit/game-details.test.ts`, 6 test):
  - Künye ve üye görevleri kaydediliyor:
    - başka takımdan kimliğe görev yazılmıyor;
    - http bağlantı ve 80 karakterden uzun görev reddediliyor;
    - boş bırakılan alan boş saklanıyor.
  - Görsel ve video:
    - kapak tek; eski kapak depodan da siliniyor;
    - en çok 6 ekran görüntüsü;
    - video yerine PNG, kapak yerine MP4 ve SVG/betik içeriği reddediliyor;
    - kaldırma çalışıyor; denetim kaydı yazılıyor.
  - Takım dışı kişi görsel ekleyemiyor. Son tarihten sonra ekleme yok.
  - Erişim:
    - yayından önce kapak oturumsuz kişiye ve yabancıya 404;
    - yayında herkese açık, `image/png` olarak dönüyor;
    - oyun sayfasında künye, 5 ekran görüntüsü ve video var;
    - herkese açık sayfada soyadı kısaltılıyor ve e-posta yok; takım tam adı görüyor;
    - listede kapak ve tür var.
  - Yayındaki oyunun görselleri değiştirilemiyor.
  - Türkçe harflerle soyadı kısaltma doğru.
- **Demo tohumu testi:**
  - 2025'in ilk üç oyununda tür, kapak, 2 ekran görüntüsü ve görevli ekip var;
  - ikinci çağrı bir şey eklemiyor.
- **Etkilenen testler:** AT-13, AT-23, `games.test.ts`, `media.test.ts` geçti. Medya duvarı dosya yolu ortak yardımcıya taşındı.
- **Tarayıcı** (`next start`, demo verisi, demo katılımcıya deneme takımı):
  - Oyun kaydında yeni alanlar ve üye görevi alanı var. Bilgi kaydedilmeden görsel formu yerine uyarı çıkıyor.
  - http kaynak bağlantısı alan hatası verdi; https ile "Oyun bilgisi kaydedildi."
  - Yüklemeler:
    - kapak, ekran görüntüsü ve MP4 video eklendi;
    - video türünde PNG "Dosya kabul edilmedi." hatası verdi;
    - 3 küçük resim yüklendi.
  - Takımın önizlemesinde kapak, künye (Bulmaca, Godot, GDScript), kaynak kodu ve video bağlantıları, video oynatıcı, ekran görüntüsü ve ekip ("Kaan Katılımcı: Programlama, ses") göründü.
  - Oturumsuz kişi yayında olmayan oyunun kapağını alamadı (404).
  - `/oyunlar` listesinde 3 arşiv oyununun kapağı yüklendi.
  - Arşiv oyunu sayfasında "Ada Y. · Programlama, oyun döngüsü" ve "Nasıl oynanır" bölümü var. Kapak `image/png`, `nosniff` ve `public, max-age=300` başlıklarıyla geldi.
  - Mobil (390 px) oyun ve kayıt sayfasında taşma yok. Konsol hatası yok.
- **Düzeltmeler:**
  - Yüklemeden sonra form yeniden kurulduğu için başarı mesajı kayboluyordu; giderildi.
  - Oyun, jüri ve eğitim başlıkları Türkçe büyük harfe çevriliyor ("KULESİ").
- Tam takım: 59 dosya / 299 test geçti. `npm run typecheck` temiz. `next build` başarılı.

## FEAT-24 Etkinlik bilgisi, ekip, görünürlük, ön izleme, profil (2026-12-14)

Ödev metninin 01, 02 ve 18. maddelerindeki eksikler kapatıldı (bkz. `docs/odev-uyum-denetimi.md`).

- **Birim testleri** (`tests/unit/event-info-profile.test.ts`, 6 test):
  - Konum, iletişim e-postası ve kurallar kaydediliyor ve vitrine geliyor; hatalı e-posta reddediliyor.
  - Profil: ad, telefon, unvan ve tanıtım güncelleniyor; hatalı telefon reddediliyor; denetim kaydında değer yok.
  - Ekip listesi:
    - yalnızca profili açık ve aktif ekip üyelerini içeriyor; katılımcı ve gizli profil listede yok;
    - e-posta ve telefon dönmüyor; pasif kullanıcı listeden düşüyor.
  - Görünürlük kapatılınca ekip, SSS, sponsor ve kural verisi vitrin verisinde boş geliyor; kontenjan bayrağı kapalı.
  - Ön izleme:
    - taslak etkinliği oturumsuz kişi ve başka etkinliğin organizatörü göremiyor (403); kendi organizatörü görüyor;
    - olmayan etkinlik 404 veriyor.
  - Arşivde konum, eğitim programı ve ekip var. Yarışma teması açıklanma zamanından önce boş, sonra dolu.
- **AT-11:** arşivdeki tema `getJamState` üzerinden okunuyor. Kaynakta `jamTheme` izinli dosyalar dışında geçmiyor; test bunu doğruladı.
- **Demo tohumu testi:**
  - etkinlik konumu ve ekip unvanları var;
  - 2025 arşivinde 4 eğitim oturumu ve eğitmen var;
  - ikinci çağrı bir şey eklemiyor.
- **Tarayıcı** (`next start`, demo verisi):
  - Vitrinde "Nerede, kime sorulur?" bölümü (konum, iletişim, 3 paragraf kural) ve 3 kişilik ekip görünüyor; sayfada e-posta adresi geçmiyor.
  - Etkinlik editöründe yeni alanlar ve "Vitrini ön izle" bağlantısı var.
  - Organizatör için ön izleme şeridi görünüyor.
  - "Vitrin görünürlüğü" sekmesinde sponsorlar kapatılınca bölüm ön izlemeden kalktı.
  - Profil sayfasında hatalı telefon alan hatası verdi. Kayıttan sonra "Profilin kaydedildi." mesajı çıktı ve yeni unvan vitrinde göründü.
  - Oturumsuz ön izleme 404 sayfası gösterdi (noindex). HTTP durumu kök `loading.tsx` yüzünden 200; diğer 404 sayfalarında da durum aynı.
  - Arşiv 2025 sayfasında konum, Eğitim programı (4 oturum), Ekip ve Sponsorlar bölümleri var. Açıklanma zamanı geçtiği için yarışma teması da bilgi satırında görünüyor.
  - Mobil (390 px) vitrin ve arşivde taşma yok. Konsol hatası yok.
- Tam takım: 58 dosya / 292 test geçti. `npm run typecheck` temiz. `next build` başarılı.

## FEAT-23 Başvuru ve seçimde ödev uyumu (2026-12-14)

Ödev metni (`Game_Jam_Donem_Projesi.pdf`) maddelerle kodla karşılaştırıldı; eksikler `docs/odev-uyum-denetimi.md` belgesinde listelendi. Bu bölüm madde 02, 03, 04 ve 10'daki eksiklerin kapatılmasını kapsar.

- **Birim testleri** (`tests/unit/application-compliance.test.ts`, 9 test):
  - AGNO zorunlu, 0–4 arası, en çok iki ondalık; "3,25" yazımı 325 olarak saklanır.
  - Kategori zorunlu; deneyim, teknolojiler, portfolyo ve motivasyon isteğe bağlı; portfolyoda yalnızca https bağlantı.
  - Fakülte ve bölüm ayardaki listeden olmalı.
  - E-posta doğrulanmadan ve öğrencilik onaylanmadan kabul yok; takip bağlantısı açılınca e-posta doğrulanır.
  - Manuel kararda gerekçe zorunlu ve denetim kaydına yazılıyor.
  - Kabulde kategori takım becerisine yazılıyor.
  - Süre içinde güncelleme çalışıyor; AGNO değişince öğrencilik onayı düşüyor; süre bitince ve geçersiz bağlantıyla reddediliyor.
  - AGNO ve kategoriye göre süzme, AGNO'ya göre sıralama ve AGNO katkısı (3,80 ortalama, 20 puan ayarıyla +19).
  - Kategori kontenjanı: toplamla tutarsız giriş reddediliyor; asil liste kategori başına sınırlı; dolu kategoriye kabul 409; doğrulanmamış aday listeye girmiyor.
- **Güncellenen testler:** kabul testlerindeki manuel kararlara gerekçe eklendi. CSV başlığı Kategori ve AGNO sütunlarıyla güncellendi. Demo başvuru tohumu için test eklendi (8 aday; 5'i listede, 1'i doğrulanmamış, 2'si puansız).
- **Tarayıcı** (`next start`, demo verisi):
  - Başvuru formunda 4,7 AGNO alan hatası verdi; 3,45 ile gönderim Lobi'ye yönlendi ve "e-posta doğrulandı" satırı göründü.
  - Güncelleme sayfası mevcut değerlerle açıldı. AGNO 3,50 yapılınca "yeniden onaylanacak" uyarısı çıktı.
  - Aday listesinde AGNO sütunu ve doğrulama rozetleri doğru göründü. "Tasarımcı, en düşük AGNO 3, AGNO'ya göre" süzmesi 3 aday döndürdü. CSV'de Kategori ve AGNO sütunları var.
  - Aday kartında doğrulanmadan kabul hata verdi. Öğrencilik onaylandıktan sonra gerekçeli kabul çalıştı (KABUL).
  - Etkinlik editörü 10+5≠40 kontenjan girişini reddetti. Ayarlarda "Fakülte ve bölüm" sekmesi ve "AGNO katkısı" alanı var.
  - Mobil (390 px) güncelleme sayfasında ve aday kartında taşma yok. Konsol hatası yok.
- Tam takım: 57 dosya / 285 test geçti. `npm run typecheck` temiz. `next build` başarılı.

## FEAT-22 Canlıya alma hazırlığı: güvenlik, performans, operasyon (2026-12-13)

- **Güvenlik (NFR-SEC.5)**
  - Nonce'lu CSP eklendi (`src/proxy.ts`). `tests/unit/csp.test.ts`, 2 test:
    - betikler yalnızca nonce ile çalışır; `unsafe-eval` yalnızca geliştirmede;
    - `frame-ancestors 'none'`;
    - oyun origin'i yalnızca `frame-src`'de;
    - HTTPS'te `upgrade-insecure-requests`.
  - Tarayıcı (`next start`): CSP ihlali 0, konsol hatası yok.
    - Anonim 11 sayfa;
    - katılımcı 9 sayfa;
    - organizatör 21 sayfa (16 etkinlik sekmesi dahil);
    - admin 3 sayfa.
    - Nonce'lu tercih betiği çalıştı (tema "day" uygulandı, açılış "play"). Harita canvas'ı çizildi. Server action (bütçe kaydı) çalıştı.
  - Başlıklar:
    - CSP, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy`, `Referrer-Policy` var;
    - `X-Powered-By` yok;
    - HSTS yalnızca `APP_ORIGIN` https iken.
  - `npm audit --omit=dev`: 0 açık. `npm audit` (tümü): 4 orta düzey bulgu, yalnızca geliştirme aracı drizzle-kit'in esbuild bağımlılığında; canlıya gitmez.
  - Depoda sır taraması: bulgu yok.
- **Performans (NFR-PERF.1)**
  - Servis katmanı (`tests/perf/`): 100 eş zamanlı başvuru, 0 hata (%0,0), toplam 99 ms (PGlite).
    - 100 başvuru satırı, 100 dosya ve 100 alındı e-postası oluştu.
  - HTTP (`npm run load-test -- http://localhost:3100 100`, `next start`, tek süreç, yerel makine): 700 istek, hata oranı %0,00.

    | Yol | p50 | p95 |
    | --- | --- | --- |
    | `/` | 985 ms | 1378 ms |
    | `/harita` | 781 ms | 783 ms |
    | `/oyunlar` | 561 ms | 563 ms |
    | `/arsiv` | 583 ms | 584 ms |
    | `/medya` | 677 ms | 678 ms |
    | `/api/medya` | 116 ms | 117 ms |
    | `/api/health` | 32 ms | 33 ms |

    Süreler 100 isteğin aynı anda kuyruğa girdiği durumdur.
- **Operasyon (NFR-OPS.2)**
  - `tests/unit/backup.test.ts`: PGlite dökümü boş klasöre aynen geri yüklenir; dolu klasörün üzerine yazılmaz.
  - Betikler E2E verisiyle denendi:
    - `npm run backup`: `db.tar.gz` 5,4 MB ve `files.tar.gz` (izin 600);
    - `npm run restore` boş klasöre açtı. Sunucu geri yüklenen veriyle açıldı: medya duvarı 3 kare, dosya 200, sponsor şeridi var;
    - ikinci geri yükleme "boş değil" diyerek reddedildi;
    - `npm run db:demo`: `--yes` olmadan ve üretimde `ALLOW_DEMO` olmadan reddetti.
  - `GET /api/health`: `{"ok":true,"db":"ok"}`.
  - CI'a üretim derlemesi ve `npm audit --omit=dev` eklendi.
- Tam takım: 56 dosya / 275 test geçti. `npm run typecheck` temiz. `next build` başarılı.
- Açık konular:
  - AT-02 ve AT-24'ün gerçek PostgreSQL'de tekrarı: yerelde Postgres yok; canlı ortamda ya da CI'da yapılacak.
  - HTTPS canlı adres: initial-deployment aşamasında.

## FEAT-21 Sponsor, bütçe ve envanter, SCR-28 (2026-12-13)

- Kapsam:
  - Bütçe sekmesi: özet, maliyet kalemleri, sponsorlar, gelir/gider, envanter ve görev dağılımı, ikram planı;
  - vitrin sponsor şeridi;
  - rapor ve dışa aktarmada gelir, gider, bakiye ve maliyet kalemleri; yıllar arası raporda gelir ve gider.
- Birim (`tests/unit/budget.test.ts`, 4 test):
  - yalnızca etkinliğin organizatörü erişir; arşiv salt okunur;
  - sponsor: doğrulama, yalnızca https, benzersiz ad; kutucuk boşken gizlenir; vitrinde tutar yok;
  - gelir/gider, envanter ve ikram:
    - sponsorlu ve bağış kalemler gidere yazılmaz;
    - kategori birleştirme (elle ikram + ikram planı);
    - bakiye ve katılımcı başına maliyet;
    - sorumlu yalnızca etkinlik ekibinden;
    - denetim kaydına tutar yazılmaz;
  - "Maliyet kalemleri", "Bütçe" ve "Ayni destekler" tabloları rapora girer.
- Birim, `seed-demo.test.ts`: bütçe demosu.
- Tarayıcı (`next start`, demo organizatör):
  - açılışta 3 sponsor şeridi; tutar sızmıyor;
  - özet: gelir 50.000 TL, gider 38.550 TL;
  - hatalı tutar alan hatası verdi; gider eklenince özet ve çubuklar güncellendi;
  - envanter durum/miktar güncellemesi kaydedildi; ikram eklendi;
  - sponsor gizlenince açılış sayfasından düştü;
  - Raporlar sekmesinde Bütçe kartı; CSV'de bakiye ve maliyet kalemleri;
  - 390 genişlikte taşma yok; konsol hatası yok.
- Tam takım: 53 dosya / 271 test geçti. `npm run typecheck` temiz. `next build` başarılı.

## FEAT-20 Medya ve sosyal, SCR-17 (2026-12-13)

- Kapsam:
  - medya duvarı `/medya`: albüm ve etiket süzgeci, paylaşım, beğeni, yorum, şikâyet;
  - ayrıntı sayfası `/medya/[id]`;
  - canlı duvar `/medya/canli`;
  - moderasyon sekmesi;
  - Park kapısı açıldı; arşivde "Kamptan kareler" bölümü.
- Birim (`tests/unit/media-files.test.ts`, 4 test):
  - JPEG: EXIF/GPS, XMP, IPTC ve yorum silinir; yön korunur; tarama verisi aynı kalır;
  - PNG, WebP ve GIF: metin, EXIF ve XMP parçaları atılır; yapı geçerli kalır;
  - MP4: `udta` ve `meta` aynı boyutta `free` olur;
  - SVG, HTML, HEIC, bozuk, boş ve 10 MB üstü dosyalar reddedilir.
- Birim (`tests/unit/media.test.ts`, 6 test):
  - yetki, taslak etkinlik ve dosya doğrulaması;
  - bekleyen içerik yalnızca yükleyene ve moderatöre görünür, başkasına 404;
  - onay akışı; organizatörün paylaşımı doğrudan onaylı; duvarda kişi bilgisi yok;
  - beğeni aç/kapa; yorumlar üyelere açık, adlar kısaltılmış; yorum gizleme;
  - 3 şikâyet içeriği otomatik gizler ve kuyruğa düşürür; moderatör geri açar;
  - yükleyen kendi paylaşımını siler; günlük 20 paylaşım sınırı.
- Birim, diğer:
  - `seed-demo.test.ts`: medya demosu;
  - `campus-map.test.ts`: Park kapısı açık.
- Tarayıcı (`next start`, demo hesaplar):
  - anonim duvar: 3 kare, süzgeçler, paylaşım formu yok;
  - katılımcı sentetik GPS EXIF'li bir JPEG yükledi. "Onay bekliyor" rozeti çıktı. Sunulan dosyada GPS ve EXIF yoktu; görüntü açıldı (320 px);
  - beğeni, yorum ("Kaan K.") ve şikâyet çalıştı;
  - organizatör: gerekçesiz reddetme hata verdi, onay sonrası sayaçlar güncellendi; şikâyetli içerik listelendi ve "Şikâyeti kapat" çalıştı;
  - canlı duvar 6 saniyede kare değiştirdi;
  - arşivde 2 kare; haritada `/medya` bağlantıları;
  - API: 200 ve 206 (Range); taslak etkinlik ve bilinmeyen kimlik 404; `nosniff` ve `sandbox` CSP;
  - 1440 ve 390 genişlikte taşma yok; konsol hatası yok.
- Tam takım: 52 dosya / 266 test geçti. `npm run typecheck` temiz. `next build` başarılı.

## FEAT-19 Oyuncu paneli, SCR-07 çapa ekran (2026-12-13)

- Kapsam: katılımcı rolünde `/panel` SCR-07 kabuğu:
  - envanter menüsü, HUD şeridi (aktif bölüm ve sıradaki bölüme geri sayım);
  - 4 ilerleme çubuğu (başvuru, devam, yaratıcı girdi, teslim) ve "Sıradaki görev";
  - takım kartı, son duyurular, başarımlar ve "BAŞARIM AÇILDI" DinoToast.
- Diğer rollerin paneli değişmedi.
- Birim (`tests/unit/player.test.ts`, 5 test):
  - yalnızca katılımcı okur (jüri ve organizatör 403);
  - boş oyuncu: takım yok; sandık açıkken görev girdiler, kapanınca jam rolü;
  - jam sürerken kesinleştirmeyen takımın görevi teslim; kesinleştirende "Oyun teslim" başarımı;
  - süren oturum her görevden önce gelir; ilk yoklama başarımı ve devam %100;
  - duyurular yalnızca bu etkinlikten ve katılımcı hedefli olanlar (jüriye özel görünmez).
- Tarayıcı (`next start`, demo katılımcı):
  - kabuk 9 envanter bağlantısı, HUD geri sayımı, 4 çubuk, "Yaratıcı girdilerini yaz" görevi ve takımsız boş durumla açıldı;
  - toast ilk girişte "Kampa kabul" gösterdi, yenileyince tekrar çıkmadı;
  - 1440 ve 390 genişlikte taşma yok;
  - organizatör panelinde oyuncu kabuğu yok;
  - konsol hatası yok.
- Tam takım: 50 dosya / 255 test geçti. `npm run typecheck` temiz. `next build` başarılı.

## FEAT-18 Piksel Kampüs Haritası (2026-12-13)

- Kapsam: SCR-02 `/harita` (Vitrin, Konsept C).
  - Kapılar: Saat Kulesi, BAÜN, Teknokent, Park (medya duvarı FEAT-20'ye kadar kilitli) ve Arşiv kapısı.
  - Kapı kartlarındaki canlı bilgi veritabanından gelir (FR-02.5).
- Birim (`tests/unit/campus-map.test.ts`, 5 test):
  - her kapı başlangıçtan kesintisiz bir yolla ulaşılabilir; binalar engeldir;
  - binaya tıklamak kapısına götürür;
  - adım kenara ya da engele çıkmaz;
  - harita verisinde yarışma teması yok (AT-11);
  - sonuç bağlantısı yalnızca açıklama zamanından sonra çıkar;
  - yayında etkinlik yokken harita çalışır.
- Tarayıcı (`next start`):
  - 1440×900: klavyeyle 8 sola ve 1 yukarı adım Dino'yu Saat Kulesi kapısına götürür, kart açılır, `aria-live` duyurur;
  - bina karosuna yukarı adım engellenir;
  - Teknokent binasına tıklayınca Dino karo karo kapıya yürür;
  - Arşiv kapısında Enter `/arsiv`'e gider;
  - sayfa kaymaz.
  - 390×844 dokunmatik: yön düğmeleri görünür ve Dino'yu kapıya götürür; kart haritanın altında tam genişlikte açılır; yatay taşma yok.
  - Konsol hatası yok.
- Tam takım: 49 dosya / 250 test geçti. `npm run typecheck` temiz. `next build` başarılı.
- Not: harita yürüyüş animasyonu tasarım dokümanına göre görsel parçadır; elle doğrulandı (ekran görüntüleri).

## FEAT-17 Yönetim paneli ve raporlar (2026-12-13)

- Kapsam: FR-19.1. Ekran: SCR-20 (etkinlik "Raporlar" sekmesi ve `/yonetim/raporlar`). İndirme: `/api/etkinlikler/[id]/rapor` ve `/api/raporlar` (`?format=csv|xlsx|pdf`).
- Birim (`tests/unit/reports.test.ts`, 7 test):
  - yetki: jüri, katılımcı ve eğitmen 403; bozuk kimlik 404;
  - başvuru (durum, fakülte, sınıf), devam (ortalama, eşik altı), teslim, jüri ve bütçe (ödenen, bekleyen, saat) sayıları doğru;
  - yıllar arası: organizatör yalnızca kendi etkinliğini, admin hepsini görür;
  - CSV: BOM; hiçbir hücre formül karakteriyle başlamaz; ad, e-posta, öğrenci no, telefon ve jüri yorumu yok;
  - XLSX: geçerli paket, sayılar sayı hücresi, `<f>` formül yok, özel karakterler kaçışlı;
  - PDF: geçerli başlık ve son ek, etkin içerik yok, çok sayfa, Türkçe harf kodlaması;
  - dışa aktarma denetime yazılır (`report.exported`).
- Dosya doğrulama: örnek xlsx macOS önizlemesiyle açıldı (Türkçe, `&` ve `<`, sayılar, "=1+1" metin kalır). Örnek PDF resme çevrildi; beşten çok sütunlu tabloda A4 yatay, sütunlar içeriğe göre.
- Tam takım: 48 dosya / 245 test geçti. `npm run typecheck` temiz. `next build` başarılı.
- Tarayıcı (`next start`, demo admin):
  - yıllar arası tablo 3 etkinliği gösteriyor;
  - 2025 raporunda KPI'lar, boş bölümler (Dino) ve çubuklar doğru;
  - 1440 ve 390 genişlikte taşma yok;
  - üç indirme 200 döner, doğru `Content-Type`, `attachment`, `private, no-store` ve dosya imzası (BOM, `PK`, `%PDF`);
  - girişsiz 401, geçersiz biçim 400;
  - konsol hatası yok.

## FEAT-16 Etkinlik arşivi ve Hall of Fame (2026-12-12)

- Kapsam: FR-18.1, AT-20 (arşiv kendi temasını korur). Ekran: SCR-19 `/arsiv` (yıl filtresi) ve `/arsiv/[slug]`.
- Birim (`tests/unit/archive.test.ts`, 6 test):
  - yalnızca arşiv etkinlikleri listelenir ve yıl filtresi çalışır;
  - yayındaki, taslak ya da olmayan etkinlik açılmaz (404);
  - başka etkinliğe yeni tema yayımlamak arşivin temasını değiştirmez;
  - istatistik, kürsü, ödül ve yalnızca yayındaki oyunlar doğru;
  - sonuç açıklanmadan kazanan gösterilmez;
  - çıktıda e-posta, ad, jüri yorumu ya da kişisel alan yok;
  - arşiv yeniden yayına alınamaz.
- Demo verisi (`seedArchiveDemo`, yalnızca geliştirmede): 2025 için 6 sentetik takım ve oyun, jüri puanları ve 5 ödül. Sentetik jüri hesapları pasif, girişe kapalı (`tests/unit/seed-demo.test.ts`).
- Tam takım: 47 dosya / 238 test geçti. `npm run typecheck` temiz. `next build` başarılı.
- Tarayıcı (`next start`, 1440×900 ve 390×844):
  - liste, etkinlik sayfası, boş yıl ve 404 durumları doğru;
  - sayfa 2025'in kendi tema rengiyle boyanıyor (`--color-accent-glow: #B8683A`);
  - yatay taşma yok, konsol hatası yok;
  - oyun (`/oyunlar/[id]`) ve tam sıralama (`/sonuclar/dino-jam-2025`) bağlantıları açılıyor;
  - sayfa HTML'inde sentetik hesapların e-postası ya da adı yok.
- Not: var olmayan arşiv adresi, sitenin diğer dinamik sayfaları gibi akışlı yanıtla 200 + `noindex` + 404 ekranı döner.

## SCR-01 Logo açılışı her ana sayfa yüklemesinde oynar (2026-12-12)

- Değişiklik: oturum başına bir kez kuralı (sessionStorage `intro-seen`) kaldırıldı. Piksel küp logo açılışı ana sayfa her yüklendiğinde bir kez oynar; site içi gezinmede tekrar etmez, hareket kapalıysa oynamaz.
- E2E (kullanıcının dev sunucusu, temiz profil): ilk yüklemede `data-intro="play"`, ~5.7 sn sonra `done`; aynı sekmede yenileyince açılış baştan oynadı (`__logoT` sıfırlandı). Konsol hatası yok.
- `npm run typecheck` temiz; vitest 46 dosya / 231 test geçti.

## SCR-01 Kaydırma Dino'su: yavaş ve kontrollü zıplama (2026-12-12)

- Değişiklik: Dino artık kaydırmayı anında takip etmiyor. Duraklar arasında sırayla ilerliyor: çömeliyor, kavisli zıplıyor, iniyor (ezilme + toz) ve kısa bir mola veriyor. Hiçbir zaman ışınlanmıyor; çok gerideyse zıplamaları biraz hızlanıyor.
- 7 dünyayı 3B adalara çevirme denemesi kullanıcı isteğiyle geri alındı; dünya kartları değişmedi.
- `npm run typecheck`: temiz. `npx vitest run`: 46 dosya / 231 test geçti. `next build`: başarılı.
- E2E (headless Chrome, `next start`): 1440×900 ve 390×844. Sayfanın sonuna tek seferde atlanınca Dino durakları tek tek geçip footer'a vardı (masaüstünde 7, mobilde 6 ara konum ölçüldü). Konsol hatası yok.

## 2026-12-12 · SCR-01 açılış oturum başına bir kez

- Logo açılışı artık her oturumun ilk ana sayfa açılışında oynar (`sessionStorage["intro-seen"]`); aynı sekmede ana sayfaya dönünce tekrar etmez, yeni sekmede/oturumda yine oynar. `/?intro` ile her zaman. Eski kalıcı kayıt (`localStorage`) yok sayılır.
- E2E: 1. sekme ilk açılış `play` → `done`; aynı sekmede yeniden yükleme açılışsız; yeni sekmede `play`. Vitest: 46 dosya, 231 test geçti.

## 2026-12-12 · SCR-01 açılış tek sefer + hero dioraması (HeroDiorama)

- **Açılış yalnızca ilk ziyarette:** `localStorage["intro-seen"]`; `/?intro` ile yeniden oynar. E2E: ilk yüklemede `intro=done`, ikinci yüklemede açılış yok, hero ve Dino doğrudan geliyor.
- **Diorama (Three.js):** Hero'nun piksel çizimi değişmeden gerçek 3B derinliğe taşındı. Arka (Saat Kulesi, rektörlük) z=−60, ön (Teknokent, ağaçlar) z=−25, zemin z=0 düzlemleri. Kamera dinlenirken görüntü CSS çizimiyle aynı: aynı karede diorama açık ve kapalı karşılaştırıldı, fark yalnızca 1 px'lik kenar yuvarlaması ve zaten hareketli yıldız/yağmur/sayaç (%2). İmleç ve kaydırma kamerayı kaydırıyor (mercek kaydırmasıyla zemin ve Dino sabit), katmanlar derinliklerine göre ayrışıyor.
- **Gece hayatı:** Sanattaki pencereler bağlı bölge analiziyle bulunur (yansımayla bölünen pencereler birleştirilir), tek tek ve seyrek yanıp söner. Bayrak dalgalanır, katmanlar arasında ateş böcekleri, gökte arada kayan yıldız.
- **Kapsam:** Hareket kapalıysa, WebGL yoksa ya da "sade" düzende çalışmaz; CSS katmanları aynen kalır. Hero görünmüyorken ya da sekme arka plandayken çizim durur.
- **E2E (üretim derlemesi):** 1440×900 ve 390×844'te dinlenme, imleç sola/sağa, canlı ve kaydırma kareleri incelendi. İlk ziyaretteki logo açılışı dioramayla birlikte kesintisiz. Konsol hatası yok.
- `npm run typecheck` temiz. Vitest (uzatılmış süre): 46 dosya, 231 test geçti.

## 2026-12-12 · SCR-01 piksel küp logo açılışı (LogoIntro)

- Zarf/kart kurgusu kaldırıldı; yerine oyun stüdyosu tarzı logo açılışı geldi (Three.js). Uzaydan gelen neon piksel küpler soldan sağa dalga hâlinde ana ekran başlığının harflerini kurar. Voksel Dino başlığın altından koşar, üstünden atlar ve sağdan çıkar. Kamera eğik çekimden önden kadraja döner.
- Başlık küpleri ana ekrandaki gerçek h1'den örneklenir: her harfin ekran kutusu Range ile okunur, aynı fontla çizilip ızgarayla taranır. Son kamerada z=0 düzlemi ekranla birebir örtüşür, ışıklar söner ve küpler düz başlık rengini alır. Arkada ana ekranın görüntüsü belirir, açılış söner. `data-reveal="soft"`: başlık beklemeden görünür (özgüllük düzeltmesiyle), diğer HUD öğeleri sırayla gelir, Dino düşer.
- E2E (üretim derlemesi): 1440×900'de açılış 5,7 sn'de bitti. Geçiş karelerinde 3B başlık ile gerçek başlık aynı konumda. 390×844 mobilde başlık doğru yerde. Konsol hatası yok.
- `npm run typecheck` temiz. Vitest (uzatılmış süre): 46 dosya, 231 test geçti.

## 2026-12-12 · SCR-01 davet açılışı oyun diline çevrildi

- Davet kurgusu (zarf açılır, kart çıkar) korundu, düğün çağrışımı yapan her şey değişti: keten masa → ızgaralı oyun matı; krem kâğıt zarf → koyu, neon devre izli zarf; mum mühür → kırılan sekizgen piksel Dino kilit rozeti (neon piksel kırıntılar); altın varaklı kart → holografik oyuncu kartı ("Oyuncu giriş kartı · Sezon 2027 · Davetlisin", barkod, PRESS START).
- Kartın penceresinde ana ekranın ilk görüntüsü çizili, pencere oranı ekran oranına eşit. Kamera pencereye dalıp ekranı tam doldurunca açılış solar, `data-reveal="soft"`: katmanlar yerinde kalır, HUD belirir, Dino düşer. Dikey ekranda zarf ve kart dikey kurulur.
- E2E (üretim derlemesi): 1440×900'de açılış 7,5 sn'de bitti, son kare ile ana ekran örtüşüyor. 390×844 mobilde zarf, kart ve pencere doğru. Konsol hatası yok.
- `npm run typecheck` temiz. Vitest (uzatılmış süre): 46 dosya, 231 test geçti.

## 2026-12-12 · SCR-01 davetiye açılışına dönüş

- Kullanıcı isteğiyle oyuncu kartı (CardIntro) kaldırıldı, 3B davetiye (InviteIntro: mum mühür, açılan zarf, varaklı kart, konfeti, karta dalış) geri geldi. Davetiye yeni açılış protokolüne bağlandı (`data-intro3d`, ilerleme saati ilk kareden sonra başlar, negatif dt sıfırlanır, sabit zaman aşımı yerine kare gelmezse bitiren bekçi).
- Davetiye bitince `data-reveal="on"`: piksel sahne katman katman kurulur, Dino düşer. Kaydırınca gezen Dino aynen duruyor.
- E2E (üretim derlemesi, 1440×900): davetiye 7,3 sn'de bitti, `intro=done`, konsol hatası yok. Ekran görüntüleri: mühürlü zarf, açılan kart, ana ekran.
- `npm run typecheck` temiz. Vitest (uzatılmış süre): 46 dosya, 231 test geçti.

## 2026-12-11 · SCR-01 oyuncu kartı açılışı ve kaydırma Dino'su

- **Açılış (CardIntro, Three.js):** Holografik "oyuncu giriş kartı" (DINO JAM 2027, sezon/seviye, barkod, PRESS START) dönerek masaya düşer, konfeti saçılır, camgöbeği ışık kartın üzerinden geçer. Kamera kartın penceresine dalar. Davetiye/zarf öğesi yok.
- **Kesintisiz geçiş:** Kartın penceresi ana ekranın kendisini gösterir: hero katmanları gerçek konumlarında, `object-fit: cover` kırpması da hesaba katılarak çizilir. Son karede pencere ile ana ekran piksel piksel örtüşür (1440×900 ekran görüntüleriyle karşılaştırıldı). Açılış bitince `data-reveal="soft"` ayarlanır: katmanlar yerinde kalır, yalnızca HUD belirir ve Dino yukarıdan düşer.
- **ScrollDino:** Hero'dan sonra Dino kaydırmaya bağlı olarak şerit → bölüm başlığı → 7 dünya kartı → arşiv kapısı üzerinde zıplar, yukarı kaydırınca geri gider. Kısa sayfada durak anahtarları en fazla kaydırma mesafesine sığdırılır. Sayfa dibinde, belirmeyi bekleyen öğeler de gösterilir.
- **E2E (headless Chrome, üretim derlemesi, :3100):** Kart 6,2 sn'de bitti, `intro=done`, hata yok. Masaüstü 1440×900 ve mobil 390×844'te kaydırma adımlarında Dino görünür ve doğru durakta, yatay taşma yok, konsol hatası yok.
- **Kontrol:** `npm run typecheck` temiz. `npx vitest run --hookTimeout=40000 --testTimeout=40000`: 44 dosya, 215 test geçti.

## 2026-12-11 · FEAT-15 sertifika ve doğrulama (AT-22)

Komut: `npm run typecheck && npx vitest run --hookTimeout=40000 --testTimeout=40000`. Sonuç: 46 dosya, 231 test, tümü geçti. Bu FEAT'e ait yeni testler: AT-22 (2 test) ve `certificates.test.ts` (14 test). Production build `next build --webpack` ile geçti. Worktree'de `node_modules` sembolik bağlantı olduğu için Turbopack paketi bulamadı; bu ortamdan kaynaklanıyor, kodla ilgili değil.

| Kapsam | Test | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| AT-22 / FR-16.2 | `AT-22-revoked-certificate.test.ts` | Gerçek PGlite kullanıldı. Belge tanımlandı; doğrulama "valid" döndü, kart GEÇERLİ yazdı ve PDF bağlantısı vardı. Organizatör iptal edince aynı numara "revoked" döndü. Numara küçük harfle ve tiresiz yazıldığında da sonuç aynı. Kart "GEÇERSİZ · İPTAL EDİLDİ" yazıyor. PDF bağlantısı yok, iptal gerekçesi görünmüyor. PDF isteği 409 alıyor (route bunu 410'a çevirir). Oyuncu listesinde iptal tarihi var. | geçti |
| FR-16.1 koşul | `certificates.test.ts` | Devam eşiğinin altındaki üye ve oyunu kesinleşmemiş takım katılım belgesi almadı. Eğitmen yalnızca bitmiş oturumu varsa, jüri yalnızca puan gönderdiyse belge aldı. Ödül belgesi sonuçlar açıklanınca kazanan takımın her üyesine gitti. İkinci toplu tanımlama 0 belge yazdı. Eş zamanlı iki toplu tanımlama aynı belgeyi iki kez yazmadı (kısmi benzersiz indeks). | geçti |
| FR-16.1 şablon | `certificates.test.ts` | İmzacı değişse de eski belgenin metni değişmedi (dondurulmuş metin). PDF `validatePdf` denetiminden geçti, etkin içerik yok. Türkçe harfler /Differences ile kodlandı. QR ve Dino çizildi. | geçti |
| İptal | `certificates.test.ts` | Kısa gerekçe 422 döndü, başka etkinliğin organizatörü 403, olmayan belge 404 aldı. Eş zamanlı iki iptalden biri geçti, diğeri 409 aldı. Denetim kaydına gerekçe değil yalnızca numara yazıldı. İptal edilen belge toplu tanımlamada geri gelmedi. Elle yeniden düzenleme yeni numara verdi; geçerli kopya varken 409, rol uymazsa 422 döndü. | geçti |
| Doğrulama | `certificates.test.ts` | Yalnızca belgede yazan alanlar döndü (kimlik, e-posta ve gerekçe yok). Bozuk ya da olmayan numara "not_found" döndü. Numara normalize edildi (O→0, I/L→1). | geçti |
| Zamanlayıcı | `certificates.test.ts` | Sonuçları açıklanan etkinlikte bir kez çalıştı; ikinci çalıştırma 0 döndü. `certificates_issued_at` işaretlendi. | geçti |

Tarayıcıda uçtan uca denendi: headless Chrome, production build, port 3200, ayrı PGlite, sentetik veri. 26 kontrolün tümü geçti.
- **Vitrin:** `/sertifika` boş durumu diploma tutan Dino ile gösteriliyor. Olmayan numarada Dino başını kaşıyor ve "Belge bulunamadı" yazıyor. Formdaki küçük harfli numara kanonik adrese yönleniyor. Geçerli belgede GEÇERLİ rozeti, QR ve PDF düğmesi var; sayfa `noindex`.
- **Kontrol odası:** "Sertifikalar" sekmesi 8 bekleyen gösterdi (3 katılım, 3 ödül, 1 eğitmen, 1 jüri); toplu tanımlama 8 belge yazdı. Elle tanımlamada yanlış tür alan hatası verdi, doğru türle belge tanımlandı. İptal formu kısa gerekçeyi reddetti; geçerli gerekçeyle iptal edildi, satırda İPTAL rozeti ve gerekçe görünüyor. Yapılandırma merkezinde imzacı alanları var.
- **AT-22 tarayıcıda:** iptal edilen numara "BELGE GEÇERSİZ" yazıyor. PDF düğmesi ve gerekçe görünmüyor, PDF isteği 410 dönüyor.
- **Oyuncu:** panelde "Sertifikalarım" kartı var. `/sertifikalarim` iki belgeyi (katılım ve ödül) gösteriyor. PDF 200, `application/pdf`.
- **Mobil (390 px):** doğrulama, Sertifikalarım ve yönetim sekmesinde yatay taşma yok.
- **Konsol:** FEAT-15'e ait hata yok. Görülen 404'ler (`favicon.ico`, `/harita` ve `/arsiv` ön yüklemesi) bu FEAT'in dışında. 410 kaydı testin bilerek yaptığı istekten geliyor.

Bulunan ve düzeltilenler:
- İptal formu satırla birlikte kaybolduğu için başarı mesajı görünmüyordu. Artık eylem `?kayit=` ile yönlendiriyor ve mesaj sayfanın üstünde çıkıyor.
- İşlem hücresindeki `row-actions` sınıfı iptal edilen satırda boş hücreyi bozuyordu; sınıf kaldırıldı.

Açık notlar:
- Bozuk yüzde kodlamalı bir adres (ör. `/sertifika/%E0%A4%A`) 500 dönüyor. Bu Next.js'in çerçeve düzeyindeki davranışı; `/oyunlar/%E0%A4%A` de aynı.
- Belge tanımlanınca e-posta gitmiyor; belge oyuncu panelinde görünüyor.
- PDF standart Helvetica kullanıyor; bağımlılık eklememek için piksel yazı tipi gömülmedi.
- QR ve PDF'teki doğrulama adresi canlıda `APP_ORIGIN` ile sabitlenmeli. Ayarlanmazsa istek başlığından türetiliyor.

## 2026-12-11 · SCR-01 yaşayan Dino (piksel sahneye dönüş)

Kullanıcı geri bildirimi: 3B arka plan yerine eski piksel sahne ve renkleri istendi. Asıl sorun sahnenin sıkıcı olmasıydı. 3B kampüs dünyası kaldırıldı (`World3D`, `lib/world3d`, `world3d.test.ts`); 3B davetiye açılışı kaldı. Davetiyeden sonra piksel katmanlar kamera girişiyle gelir (`data-reveal`), Dino gökten düşer ve zemine toz kaldırarak konar.

`HeroDino` davranışları zamana bağlı, kare hızından bağımsız:
- rastgele noktaya yürür, dönerken yumuşak yön değiştirir
- durur, etrafına bakar, başını kaşır
- yerinde ya da yürürken zıplar
- kaydırınca koşar
- PRESS START üstüne gelince oraya koşup art arda zıplar
- tıklanınca zıplar

Hareket kapalıysa ortada sabit durur. Komut: `npm run typecheck && npx vitest run --hookTimeout=40000 --testTimeout=40000`, sonuç 44 dosya, 215 test, tümü geçti. Makine yüklüyken (açık tarayıcıda WebGL sahnesi) varsayılan 10 sn ile her turda farklı dosyalarda PGlite `beforeAll` zaman aşımı görüldü; hata değil, kurulum süresi. Headless Chrome ile düşüş, bekleme, kaşınma, yürüme ve sevinç durumları poz ve konum kaydıyla doğrulandı. Konsol hatası yok, mobilde taşma yok.

## 2026-12-10 · SCR-01 gerçek 3B kampüs dünyası

Komut: `npm run typecheck && npx vitest run`. Sonuç: 45 dosya, 218 test, tümü geçti. `world3d.test.ts` voxel dünyanın deterministik olduğunu, kutuların sonlu ve sınır içinde kaldığını, Dino sprite piksel sayısının korunduğunu ve renklerin token adı olduğunu denetler. Görsel doğrulama headless Chrome (SwiftShader WebGL) ile yapıldı: masaüstü, fare, kaydırma ve mobil ekran görüntüleri alındı, konsol hatası yok, mobilde yatay taşma yok. WebGL yoksa CSS parallax sahnesi kalır.

Ek: 3B davetiye açılışı (`InviteIntro`). Masadaki zarfın mum mührü çatlar, kapak açılır, kart yükselip kameraya döner, kamera kartın içine dalar ve kampüs dünyasına geçilir. Saat ilk çizilen kareden başlar ve kare başına sınırlıdır, bu yüzden shader derlemesi animasyonu atlatmaz. Headless Chrome ile masaüstünde 5, mobilde 4 kare alındı. Kart mühür ve kapakla çakışmıyor, açılış `data-intro=done` ile bitiyor, konsol hatası yok, mobilde taşma yok. Tuş ya da tıklama ile atlanır. WebGL yoksa piksel açılış oynar.

Ek: hero HUD ve canlı sahne. Başlık, slogan, Press Start, geri sayım ve kısa bilgiler sahnenin soluna taşındı. Tekrar eden logo bandı ve başlat bölümü kaldırıldı. 3B kampüs sağdaki alana yerleşti. Dino küçüldü ve yazıya dönük duruyor; etrafına bakıyor, ara sıra zıplıyor, Press Start üstündeyken seviniyor. Sahneye şunlar eklendi: şu anki ve sıradaki iki aşamanın işaretleri (ışık sütunu ve dönen elmas, ekran içine sınırlı etiket), yürüyen öğrenciler, bulutlar, kayan yıldız. Headless Chrome ile 1440×900, 1280×720 ve 390×844 görüntüleri alındı. Etiketler görünür, konsol hatası yok, mobilde taşma yok.

Düzeltme (kullanıcı geri bildirimi): Dino'nun ortada, yazıların üst ortada olduğu düzene dönüldü. Dino eskisinden küçük, geri sayım ve kısa bilgiler sol altta. Üstteki yazılarla çakışan işaret etiketi gizlenir, elmas görünür kalır. 1440×900, 1280×720 ve 390×844 görüntüleri yeniden alındı; konsol hatası yok, mobilde taşma yok.

## 2026-12-10 · FEAT-14 duyuru ve bildirim doğrulaması

Komut: `npm run typecheck && npx vitest run`. Sonuç: 44 dosya, 215 test, tümü geçti. Production build geçti. Bu FEAT'e bağlı AT yok (P2); kapsam FR-14.1–14.2.

| Kapsam | Test | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| FR-14.1 hedef ve plan | `notifications.test.ts` | Katılımcı ve başka etkinliğin organizatörü duyuru yazamaz (403). Kısa başlık ve izinsiz rol (admin) 422. Jüriye özel duyuruyu yalnızca jüri görür. Taslak görünmez; planlı duyuru zamanı gelince görünür. Başka etkinliğin katılımcısı görmez. Vitrin yalnızca `is_public` olanları gösterir. | geçti |
| FR-14.1 okunma | `notifications.test.ts` | Okunma kişi başına tutulur; iki kez okundu demek sayıyı değiştirmez. Görünmeyen duyuru okundu sayılamaz (404). "Tümünü okundu say" doğru sayıyı döner. Organizatör listesinde okunma/alıcı sayısı doğru. | geçti |
| FR-14.1 e-posta | `notifications.test.ts` | Hemen yayınlanan duyuru hedef kitleye bir kez kuyruğa girer; tekrar dağıtım 0 döner. Planlı duyuru zamanından önce gitmez. Zamanı gelince iki eş zamanlı dağıtımdan yalnızca biri gönderir (toplam 5). E-postası gitmiş duyuru değiştirilemez ve silinemez (409). | geçti |
| FR-14.2 şablon | `notifications.test.ts` | Yer tutucu, koşullu bölüm ve mutlak bağlantı doğru üretilir. Bilinmeyen alan, kapanmamış bölüm, silinmiş bağlantı ve çok satırlı konu reddedilir. Etkinlik dışı şablon (şifre sıfırlama) düzenlenemez (404). Özelleştirilen şablon teslimde kullanılır (konu ve gövde transport'a gider). Varsayılana dönülebilir. | geçti |
| FR-14.2 hatırlatma | `notifications.test.ts` | Katılım onayı hatırlatması pencereden önce gitmez, pencerede bir kez gider, sonra tekrarlanmaz. Girdisi eksik iki katılımcıya bir kez gider. Teslim hatırlatması ayar 0 iken kapalıdır; açılınca yalnızca kesinleşmemiş takımın üyesine gider. | geçti |

Tarayıcıda uçtan uca (headless Chrome, production build, ayrı PGlite, iş saati 5 sn):
- **SCR-27 duyurular:** kısa başlıkla yayınlama alan hatası verir; hedef rol ve e-posta seçimi korunur. "Şimdi yayınla" duyuruyu yayınlar ve 2 katılımcıya e-postayı kuyruğa alır. 70 sn sonraya planlanan duyuru PLANLI görünür. Taslak eklenir, düzenlenir, silinir. E-postası gitmiş duyuru kilitlidir.
- **SCR-27 şablonlar:** 10 şablon listelenir. Önizleme yazarken güncellenir. Bilinmeyen `{{sifre}}` alanı reddedilir. Özel şablon kaydedilir, ÖZEL rozeti çıkar, önizlemede mutlak bağlantı görünür. Gövdeden `{{body}}` silinince kayıt reddedilir.
- **Zil ve /bildirimler:** katılımcının zilinde "5 okunmamış" yazar. "Okundu" düğmesi bunu 4'e indirir. "Tümünü okundu say" sıfırlar. Jüri yalnızca katılımcıya giden duyuruyu görmez ve Duyurular sekmesinde 404 alır.
- **Planlı yayın:** zamanı gelince duyuru katılımcının listesine ve vitrine düşer; iş saati e-postasını gönderir ("E-posta gitti"). Vitrinde katılımcıya özel duyuru yok.
- **Mobil:** 390 px'te taşma yok, zil görünür.

Bulunan: tarayıcı betiği formdaki ilk düğmeye tıklıyordu ("Şimdi yayınla" yerine "Kaydet"). Uygulama hatası değildi; betik metne göre düğme seçecek şekilde düzeltildi.

Açık notlar:
- Üretimde gerçek SMTP yok (FEAT-22); outbox bekler.
- Dakikalık iş saati `src/instrumentation.ts` içinde, süreç içi çalışır. Birden çok sunucu örneğinde gönderimler kilitlerle tekilleşir. Yine de canlıya almada ayrı zamanlayıcı değerlendirilecek.
- Hedef rol etiketleri oyun dilindedir (Oyuncu, Usta).

## 2026-12-10 · FEAT-13 yaratıcı girdiler doğrulaması

Komut: `npm run typecheck && npx vitest run`. Sonuç: 43 dosya, 206 test, tümü geçti. Production build geçti. Bu FEAT'e bağlı AT yok (P2); kapsam FR-09.1.

| Kapsam | Test | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| FR-09.1 dağıtım | `creative.test.ts` | Takım kendi üyelerinin girdisini almaz, bir takıma aynı girdi iki kez düşmez, havuz yetince her girdi tek takıma gider, tür sırası kavram → renk → cümle. Havuz yetmezse girdi tekrar kullanılır; uygun girdi yoksa sandık eksik kalır. | geçti |
| FR-09.1 girdi | `creative.test.ts` | Yalnızca katılımcı yazar (eğitmen ve dışarıdan biri 403). Kısa kavram, geçersiz renk, kısa cümle alan bazlı 422; aynı kavram iki kez ve çok satırlı değer 422. Kısmi kayıt, güncelleme ve boş alanla silme çalışır; renk büyük harfe çevrilir. Son tarih boşsa tema açıklama anıdır. Süre dolunca kayıt 409. | geçti |
| FR-09.1 gizlilik | `creative.test.ts` | Katılımcının yanıtında başkasının girdisi geçmez. Havuzu yalnızca organizatör görür. Sandık tema açıklanmadan üyeye boş döner; başka takımın sandığı 403. Sandık yanıtında yazan bilgisi yok. Gizlenen girdi dağıtılmaz; denetim kaydına içerik yazılmaz. | geçti |
| FR-09.1 organizatör | `creative.test.ts` | Son tarih tema açıklamasından sonra olamaz (422). Dağıtım süreden önce ve tema açıklandıktan sonra 409. Açıklamadan önce yeniden dağıtılabilir. Dağıtımdan sonra son tarih değişmez; açılan sandıkta gizleme 409. | geçti |

Tarayıcıda uçtan uca (headless Chrome, production build, ayrı PGlite; 6 katılımcı, 2 takım, tema açıklaması ~3 dk sonra):
- **SCR-10:** panelde "Yaratıcı girdiler 0/5" kartı var. Formda 2 palet × 16 kare görünür. Renk tıklamayla ve ok tuşlarıyla seçilir. Hatalı gönderimde alan hataları gelir; kavram, renk ve cümle değerleri korunur. Geçerli kayıt "Girdilerin sandıkta" der; yeniden yüklemede değerler yerinde. Panel 5/5 gösterir. 390 px'te taşma yok.
- **Gizlilik:** başka katılımcının `/girdiler` HTML'inde ilk katılımcının girdisi yok. Katılımcı Girdiler sekmesinde 404 alır.
- **Girdiler sekmesi:** 6/6 tamamlandı. Süre dolmadan dağıtım düğmesi kapalı. Tema açıklamasından sonraki son tarih reddedilir. Geçmiş bir son tarih kaydedilir. Bir girdi gerekçeyle gizlenir. Sandıklar 3/3 dolar ve gizlenen girdi dağıtılmaz.
- **Kilit:** süre dolunca katılımcı kilitli sandığı ve kendi girdilerini görür. Takım üssünde sandık kilitli, sayaç işliyor; başkalarının girdisi sayfada geçmiyor.
- **Açılış:** tema anında iki takımın sandığı açılır (kavram, renk karesi, cümle); yazan adı görünmez. Organizatörde dağıtım ve gizleme kilitlenir.

Açık notlar:
- Gizleme sonrası onay ayrı bir uyarıyla değil, satırdaki GİZLİ rozeti ve gerekçeyle gösterilir.
- Takım sandığını oyuna katma zorunluluğu denetlenmez; jüri tema uyumunda değerlendirebilir.

## 2026-12-10 · FEAT-12 eğitim kampı doğrulaması

Komut: `npm run typecheck && npx vitest run`. Sonuç: 42 dosya, 197 test, tümü geçti. Production build geçti. Bu FEAT'e bağlı AT yok (P2); kapsam FR-06.1–06.2.

| Kapsam | Test | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| FR-06.1 | `training.test.ts` | Bitiş başlangıçtan önce olunca 422. Eğitmen rolü olmayan kişi eğitmen yapılamaz. Yalnızca açıklama değişince bildirim yazılmaz; saat, yer, başlık veya eğitmen değişince katılımcılara ve eğitmenlere `session_changed` e-postası kuyruğa girer, değişikliği yapan hariç. Yoklaması olan oturum iptal edilemez (409); iptal edilen oturum için `session_cancelled` gider. Çok eğitmenli oturumda her eğitmene ayrı hakediş kaydı açılır. | geçti |
| FR-06.2 | `training.test.ts` | Materyal: izinli tür ve boyut dışı 422; betik içeren PDF 422. Katılımcı indirebilir, jüri ve başka etkinlik 404. Soru yalnızca katılımcıdan, yanıt yalnızca oturum eğitmeni veya organizatörden. Değerlendirme oturum başlamadan 409, tekrarında güncellenir. Eğitmen ortalama ve yorumları isimsiz görür. | geçti |

Tarayıcıda uçtan uca (headless Chrome, production build, ayrı PGlite; 3 oturum: biten, süren, yaklaşan):
- **Eğitim sekmesi:** takvim tablosu durumlarla birlikte görünür. Ters saat aralığı alan hatası verir. Oturum iki eğitmenle eklenir. Yalnızca açıklamayı değiştirmek "bildirim gerektiren değişiklik yok" der; yeri değiştirmek 4 kişiye bildirimi kuyruğa alır. Gerekçesiz iptal reddedilir; gerekçeli iptal takvime döner ve bildirim mesajını gösterir. Yoklama sekmesi oturum planlamayı Eğitim sekmesine yönlendirir.
- **SCR-08:** panelde "Eğitim kampı 1/3 · Şimdi: Pixel art atölyesi" kartı var. Görev listesinde üç oturum ve durumları görünür. Boş envanter mesajı, kısa soru hatası, soru kaydı ve 4 kalplik değerlendirme çalışır. Kalpler `--color-flag` ile boyanır. Katılımcı özeti göremez, eğitmen "4.0 / 5 · 1 değerlendirme" görür.
- **Materyal:** PDF ve bağlantı envantere eklenir. Betikli PDF reddedilir. İndirme katılımcıya 200 ve `attachment` döner, jüriye 404, anonim kişiye 401. Jüri oturum detayında 404 alır.
- **Mobil:** 390 px'te liste ve detay taşmaz.

Bulunan ve düzeltilen:
- Materyal yüklemesinde PDF etkin içerik taraması yoktu; `/OpenAction /JavaScript` içeren PDF kabul ediliyordu. `validatePdf` alan, etiket ve boyut seçenekleri alacak şekilde genelleştirildi; materyal PDF'leri artık başvurudaki kuralla (AT-19) taranır. Birim teste eklendi.
- Doğrulama hatasından sonra eğitmen kutuları boşalıyordu (React form sıfırlaması); oturum eğitmensiz kaydedilebiliyordu. Seçim sunucudan dönen değerle geri yükleniyor.

Açık notlar:
- E-postalar kuyruğa yazılır; gerçek gönderim canlıya almada (FEAT-22) bağlanacak. `/dev/posta` production'da kapalı olduğundan kuyruk birim testlerle denetlendi.

## 2026-12-10 · FEAT-11 kabul doğrulaması

Komut: `npm run typecheck && npx vitest run`. Sonuç: 41 dosya, 189 test, tümü geçti. Production build geçti.

| Kapsam | Test | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| AT-14 | `AT-14-jury-own-scores.test.ts` | B jürisi aynı oyunu puanlayınca kendi satırı açılır; A'nın puanı ve geri bildirimi bayt bayt aynı kalır. Girdiye A'nın `juryId`'si ve satır `id`'si eklense de yok sayılır, satır sayısı 2 kalır. B masasında A'nın notunu görmez. Organizatör, takım üyesi ve başka etkinliğin jürisi 403 alır. Sonuçlar açıklanınca jüri kendi puanını da değiştiremez (409). | geçti |
| AT-24 | `AT-24-concurrent-votes.test.ts` | 30 kişi aynı anda, her biri üçer kez oy verir (90 istek). Tam 30 oy yazılır, 60 istek 409 alır. Her kişinin tek satırı var; sonuç önizlemesindeki oy toplamı tabloyla aynı. Kendi takımının oyununa ve yayında olmayan oyuna oy verilemez. | geçti (PGlite) |
| FR-13.1–13.3 | `jury.test.ts` | Eksik kriter, 11 ve 1,5 puan 422. Kesinleşmemiş oyun 409. Taslak sonuca sayılmaz; eksik sayısı ve jüri başına gönderilen/taslak doğru. Eşit toplamlı iki oyun (70) "kriter sırası" kuralında ilk kriterle ayrılır, "paylaş" kuralında aynı sırayı alır. Ödüller doğru dağılır: sıralama (eşitse paylaşılır), kriter (eşitse paylaşılır), özel ve halkın favorisi. Oylama bitişi açıklamadan sonra olamaz. Açıklamadan önce açık sonuç yanıtında toplam, oy, kazanan ve geri bildirim yok. Kapanan oylamaya oy 409. Açıklamadan sonra sıralama ve ödüller açılır, jüri kimliği hiç geçmez. Takım geri bildirimini isimsiz görür, başka takım göremez. Ödül ve takvim kilitlenir. | geçti |

Tarayıcıda uçtan uca (headless Chrome, production build, ayrı PGlite; 2 takım, 2 jüri, iki oyun yayında):
- **SCR-15:** jüri panelinde "Jüri masası 0/2" kartı var. Listede iki oyun "PUANLANMADI" görünür. Kaydırıcılarla taslak kaydedilir; rozet TASLAK olur ve değerler korunur. Gönderince toplam 81,0 olur. İkinci jüri birincinin geri bildirimini görmez. Katılımcı jüri masasında 404 alır.
- **SCR-26:** eksik matrisi "1 EKSİK" gösterir; ikinci jüri bir oyunu puanlamadı. Sırasız sıralama ödülü alan hatası verir. Dört ödül eklenir, önizleme 80,50 / 60,00 gösterir.
- **Halkın favorisi:** `/oyunlar`'da "oylama açık" bandı var. Ziyaretçi oy verir; aynı oyunda "oy verdin ✓", diğer oyunda "başka bir oyuna verdin" görünür. Takım üyesi kendi oyununda "oy veremezsin" görür. Anonim kişi giriş bağlantısı görür.
- **Planlı açıklama:** organizatör açıklamayı 90 sn sonraya kurar. Bekleme sayfasının HTML'inde oyun adı ve kürsü yok, sayaç işliyor. Sayaç sıfırlanınca sayfa kendiliğinden yenilenir. Kürsüde 1. Yankı Mağarası (80,5), 2. Fosil Avcısı (60,0) ve kupa tutan Dino var; ödüller ve tam sıralama da açılır.
- **Açıklamadan sonra:** jüri formu kilitli. Takım oyun kaydında isimsiz geri bildirimi görür. Organizatörün ödül ve takvim formları kapanır.
- **Mobil:** 390 px'te sonuçlar ve jüri masası taşmaz; kürsü tek sütuna iner.

Bulunan ve düzeltilen:
- Kupa paletteki açık maviyle çiziliyordu. `tokens.json`'a `color.trophy` (#F2C14E) ve `color.trophy-dark` eklendi, `npm run tokens` ile üretildi.
- Oy düğmesinin giriş bağlantısı yanlış parametre (`sonra`) kullanıyordu; `next` yapıldı.

Açık notlar:
- AT-24 PGlite'ta geçti. Gerçek eş zamanlılık Postgres'te AT-02 ile birlikte yeniden koşturulmalı; garanti PK + `ON CONFLICT` olduğu için sonuç değişmemeli.
- Jüri, etkinliğin tüm kesinleşmiş oyunlarını puanlar; oyun bazında jüri ataması yok.
- Hall of Fame (SCR-16'nın arşiv kısmı) FEAT-16'da.

## 2026-12-10 · FEAT-10 kabul doğrulaması

Komut: `npm run typecheck && npx vitest run`. Sonuç: 38 dosya, 177 test, tümü geçti. Production build geçti.

| Kapsam | Test | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| AT-13 | `AT-13-late-submission.test.ts` | Son tarihten 1 sn önce sürüm kaydedilir, kesinleşir, geri alınır. Son tarih anında ve 1 dk sonra hem dosyalı hem bağlantılı sürüm 409 alır. Veritabanına satır, depoya dosya yazılmaz, `game.late_rejected` denetim izi kalır. Son tarihten sonra bilgi değişikliği, kesinleştirme ve geri alma da 409. 30 dk uzatma teslimi yeniden açar, yeni bitişte yine kapanır. | geçti |
| AT-23 | `AT-23-game-isolation.test.ts` | Oyun dosyası `Content-Security-Policy: sandbox allow-scripts allow-pointer-lock; frame-ancestors <ana site>` ile sunulur: `allow-same-origin` yok, `X-Frame-Options` yok, `nosniff`, `no-referrer`. Çerezli ve çerezsiz istek aynı yanıtı alır, `Set-Cookie` yazılmaz. Kaynakta oturum okuma yok. Ana alan adından istenince, yanlış anahtarda ve `..` yolunda 404. Oynatıcı iframe'inde `allow-same-origin`, `allow-top-navigation` ve `allow-popups-to-escape-sandbox` yok; `src` oyun origin'inde. Genel `X-Frame-Options: DENY` `/oyna` dışındaki her yola uygulanır. | geçti |
| FR-12.1–12.2 | `games.test.ts`, `game-package.test.ts` | Üye olmayan takımın oyununu göremez ve değiştiremez (403). Sürümler 1, 2… diye numaralanır. `.exe`, boş dosya, düz `http` bağlantısı ve kökte `index.html` olmayan zip 422. `..` yolu ve bozuk zip reddedilir; 151 MB'a açılan zip bombası reddedilir. Tek üst klasör soyulur, `__MACOSX` atlanır, `.wasm.gz` `Content-Encoding: gzip` ile sunulur. Başka takımın sürümü kesinleştirilemez (404). Kesinleşmiş oyuna yeni sürüm eklenemez (409). Yayını yalnızca organizatör yapar ve yalnızca kesinleşmiş oyunu yayınlayabilir. Yayındaki oyunu takım geri alamaz. Taslak oyun sayfası yabancıya 404 döner; jüri kesin sürümü görür. Eski sürüm önizlemesi yalnızca takıma ve organizatöre açık. | geçti |

Tarayıcıda uçtan uca (headless Chrome, production build, ayrı PGlite; ana site `localhost:3100`, oyun origin'i `127.0.0.1:3100`):
- **SCR-13:** boş durumda Dino ve "Henüz slot yok" görünür, sayaç "TESLİME KALAN" sayar. Dosyasız gönderim, kökte `index.html` olmayan zip ve `http` bağlantısı alan hatası verir. Zip, HTML ve https bağlantısı SLOT 01–03 olarak kaydedilir.
- **AT-23, kötü niyetli oyun:** oyun ana sitenin çerezini, `localStorage`'ı, IndexedDB'yi, üst sayfanın DOM'unu ve çerezini okumaya çalışır. Oturumla `/panel` çekmeye, açılır pencere açmaya ve üst pencereyi yönlendirmeye de çalışır. Oyunun origin'i `"null"` çıktı. Okumaların ve yönlendirmenin hepsi `SecurityError` aldı; oturumlu fetch `TypeError` aldı; `window.open` `null` döndü. Ana sayfa yerinde kaldı, oturum çerezi duruyor. Oyun kendi dosyalarını (`js/main.js`, `data.json`) yükleyebildi.
- **Yayın akışı:** SLOT 02 kesinleşir ve slotu FINAL olarak parlar. SAVE GAME formu kapanır, panel "KESİNLEŞTİ · 3 slot" gösterir. Anonim kişi kesinleşmiş ama yayınlanmamış oyunda 404 alır. Jüri önizler; `?surum=1` ile eski sürümü göremez. Organizatör Oyunlar sekmesinden yayınlar; anonim kişi oyunu rozetsiz görür ve oynar.
- **Son tarih:** bitiş geçmişe alınınca SCR-13 "teslim kilitlendi" uyarısını gösterir. Sayaç kalkar; tek kalan form (oyun bilgisi) devre dışıdır.
- **Mobil:** 390 px'te SCR-13 ve SCR-14 taşmaz.

Bulunan ve düzeltilen:
- Paket hatası hem uyarıda hem alanda aynı cümleyle iki kez görünüyordu; uyarı genel cümleye çevrildi.
- Jam arenası bittiğinde "Teslimler bir sonraki bölümde" yazıyordu; artık oyun kaydına bağlanıyor ve jam sürerken SAVE GAME düğmesi gösteriyor.

Açık notlar:
- Oyun dosyası doğrudan (iframe dışında) açılırsa korumayı CSP `sandbox` başlığı sağlar. Başlık curl ile doğrulandı. Tarayıcıda bu yol ayrıca yakalanamadı, çünkü test oyunu üst pencereyi yönlendirince sayfa değişiyor.
- Oynatma anahtarı bir yetenek bağlantısıdır: yayından kalkan bir oyunun anahtarını önceden bilen kişi dosyalara erişebilir. Sitenin çerezine ve verisine erişemez.
- Üretimde `PLAY_ORIGIN` ayrı alan adı (`play.`) olmalı; FEAT-22'de kurulacak.

## 2026-12-09 · FEAT-09 kabul doğrulaması

Komut: `npm run typecheck && npx vitest run`. Sonuç: 34 dosya, 158 test, tümü geçti. Production build geçti.

| Kapsam | Test | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| AT-11 | `AT-11-theme-secrecy.test.ts` | Açıklanmadan 1 sn önce misafir, katılımcı ve organizatör için jam durumu temayı içermez. Aynı anda vitrin verisi, etkinlik editörü, etkinlik listesi, aday listesi, kabul listesi ve `jam.theme_set` denetim kaydı da içermez (denetime yalnızca uzunluk yazılır). Kaynak taraması `jamTheme` adının izinli 5 dosya dışında geçmediğini doğrular. Açıklanma anında tema herkese açılır; sonrasında değiştirmek 409. | geçti |
| FR-11.2–11.3 | `jam.test.ts` | Temayı katılımcı yazamaz, kısa tema 422. Evreler: bekliyor → açıklandı → sürüyor → bitti. Uzatmada eğitmen 403, gerekçesiz ve 1 dk uzatma 422; 30 dk uzatma bitişi ileri alır, geçmişe ve denetime yazılır; bitmiş jam uzatılamaz (409). Görevlere başka takım ve jüri 403, takım dışından atama 422, geçersiz durum 422. Devlog kısa olunca 422; jam bitince devlog ve görev 409. Destek talebini başka takım adına açmak 403; katılımcı talep listesini göremez, yanıtlayamaz; eğitmen yanıtlar, kapatılan talep yanıtlanamaz. İzleme tablosu yalnızca organizatöre açık; jam başladıktan sonra takım sıfırlama 409. | geçti |

Tarayıcıda uçtan uca (headless Chrome, production build, ayrı PGlite, tema açıklanma zamanı seed'den 120 sn sonra):
- **Tema gizliliği:** organizatör kısa temada alan hatası alır, temayı kaydeder. Jam sekmesinin, etkinlik editörünün ve arenanın HTML'inde tema geçmez. API misafire, katılımcıya ve organizatöre `theme: null, phase: waiting` döner.
- **Takım panosu:** boş görev hata verir; iki görev eklenir, biri "Yapılıyor" sütununa taşınır. Devlog paylaşılır, destek talebi açılır.
- **Destek:** eğitmen panelinde "1 AÇIK" görünür, eğitmen talebi kutudan yanıtlar ve katılımcı yanıtı görür. Jüri destek kutusuna giremez.
- **İzleme ve uzatma:** organizatörün izleme tablosu görev ilerlemesini, devlog ve son hareket zamanını gösterir. Gerekçesiz uzatma hata verir; 30 dk uzatma geçmişte ve arenada görünür.
- **Otomatik açılış:** sayaç sıfıra inince arena API'den temayı alır ve "LEVEL START" katmanı açılır. Odak "Arenaya dön" düğmesine geçer, Esc katmanı kapatır. Arena "JAM BİTİŞİNE" sayar ve uzatmayı listeler. API artık temayı misafire de verir.
- **Açılıştan sonra:** organizatör temayı görür, tema formu kapanır. Takım sıfırlama "Jam başladı" hatası verir. Katılımcı panelindeki Jam kartı temayı ve geri sayımı gösterir.
- **Mobil:** 390 px'te arena, takım üssü, panel, destek kutusu ve Jam sekmesi taşmaz.

Bulunan ve düzeltilen:
- Arena sıfırda "Tema geliyor…" yazısında takılı kalıyordu. Yoklama effect'i kendi durum değişkenine bağlıydı, `setPolling` effect'i yeniden çalıştırıp döngüyü iptal ediyordu. Deneme sayacına çevrildi.
- `events` satırını tümüyle okuyan 7 sorgu temayı da belleğe alıyordu; hepsi temasız `eventColumns` ile okunuyor.
- Kaynak taraması `events.ts` içindeki bir yorumu yakaladı; yorum yeniden yazıldı.

Açık notlar:
- Uzatma, açık sayfalara en geç 60 sn içinde yansır.
- Teslim (FEAT-10) gelene kadar "JAM BİTTİ" ekranı yalnızca bilgi verir.
- Destek talepleri e-posta bildirimi göndermiyor (FEAT-14).

## 2026-12-09 · FEAT-08 kabul doğrulaması

Komut: `npm run typecheck && npx vitest run`. Sonuç: 32 dosya, 147 test, tümü geçti. Production build geçti.

| Kapsam | Test | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| AT-10 | `AT-10-insufficient-designers.test.ts` | 10 katılımcı, 1 tasarımcı, kural 3–5 kişi ve takım başına 1 tasarımcı: ön izleme "2 takım için en az 2 tasarımcı gerekir; şu an 1 tasarımcı var" der; kaydetme 422 verir ve `teams`, `team_members`, `team_changes` tablolarına hiçbir satır yazılmaz. | geçti |
| AT-12 | `AT-12-removed-member-access.test.ts` | Üye takım alanını görür; gerekçesiz çıkarma 422; gerekçeli çıkarmadan sonraki ilk istekte takım alanı 403 ve `myTeam` boş; geçmişte `removed` satırı eski takım adı ve gerekçeyle, denetimde `team.member_moved`. Başka takımın üyesi 403, organizatör okur. | geçti |
| FR-10.1 | `team-builder.test.ts` | 3–40 kişide boylar [min, max] içinde ve en fazla 1 fark, her takımda tasarımcı, herkes tam bir kez; her beceri takımlar arasında en fazla 1 farkla dağılır; aynı tohum aynı sonucu verir; adlar tükenince numaralanır; katılımcı yoksa ya da boy kuralı karşılanamıyorsa neden yazılır. | geçti |
| FR-10.1–10.3 | `teams.test.ts` | Katılımcı yalnızca kendi rolünü seçer, geçersiz rol 422; ön izleme yazmaz ve aynı tohumla kayıt birebir aynıdır; katılımcı takım kuramaz; ikinci kurma 409; gerekçe en az 5 karakter; dolu takıma taşıma 409; çıkarma ve geri ekleme `removed` ve `added` olarak yazılır; sıfırlama gerekçe ister, takımları siler, geçmiş kalır. | geçti |

Tarayıcıda uçtan uca (headless Chrome, production build, ayrı PGlite, 10 katılımcı):
- Katılımcı panelinde "Jam rolün" ve "Takımım" kartları görünür; rol kaydedilir; takım üssü boş durumdadır.
- Takım başına tasarımcı 2'ye çıkarılınca hata paneli "2 takım için en az 4 tasarımcı gerekir; şu an 3 tasarımcı var" der ve kaydet düğmesi gizlenir.
- Kural 1'e dönünce: aynı tohum aynı ön izlemeyi, farklı tohum farklı dağıtımı verir; kaydedilen takımlar ön izlemeyle aynıdır.
- Gerekçesiz çıkarmada alan hatası görünür. Gerekçeyle çıkarılan katılımcı "takımsız" listesine geçer, geçmişe yazılır; takım üssü ve panel kartı "bir takımda değilsin" der. Takımdaki üye kendi takımını görür.
- Jüri yönetim sayfasında 404 görür.
- Sıfırlama onay kutusu olmadan hata verir; onayla sıfırlanınca ön izleme döner ve geçmiş korunur.
- 390 px'te yönetim sayfası, takım üssü ve panel taşmaz.

Bulunan ve düzeltilen:
- Yeni `teams.minDesigners` ayarı iki eski ayar testinde beklenen nesneyi değiştirdi; testler güncellendi.
- Kartlarda "Taşı / çıkar" bağlantısı bazen satır içinde, bazen alt satırda görünüyordu; artık hep alt satırda.
- Çıkarılan üyeye "takımlar henüz açıklanmadı" yazıyordu; metin düzeltildi.

Açık not:
- Takım alanında görev, devlog ve destek FEAT-09'da gelecek.
- Taşıma en az boyu zorlamaz; boyu en azın altına düşen takım kartında "AZ" rozeti görünür.

## 2026-12-09 · FEAT-07 kabul doğrulaması

Komut: `npm run typecheck && npx vitest run`. Sonuç: 28 dosya, 134 test, tümü geçti. Production build geçti.

| Kapsam | Test | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| AT-16 | `AT-16-approved-payout-frozen.test.ts` | Varsayılan 750 TL ile onaylanan 120 dk = 1.500 TL; varsayılan 1.000 TL'ye ve kişi tarifesi 1.200 TL'ye çıkınca onaylı satır ve `payouts` kaydı 1.500 TL kalır, bekleyen satır 2.400 TL olur; kişi toplamları buna göre. | geçti |
| AT-17 | `AT-17-duration-correction-audit.test.ts` | Gerekçesiz düzeltme 422 ve denetime hiçbir şey yazılmaz; bekleyen kayıtta dakika değişir, denetimde kim, eski (180), yeni (150), gerekçe; onaydan sonra onaylı satır değişmez, +15 dk fark onaydaki saat ücretiyle ayrı düzeltme kaydı olur ve denetimde `correctionId` ile bağlanır; süre azaltma eksi tutarlı kayıt üretir. | geçti |
| AT-18 | `AT-18-payout-privacy.test.ts` | Eğitmen ve yardımcı eğitmen yalnızca kendi satırını görür (yardımcı varsayılanı 400 TL); başkasının hakediş satırı 403, kendi satırı okunur; organizatör okur; eğitmen ve başka etkinliğin organizatörü liste ve CSV alamaz. | geçti |
| FR-07.1 | `payouts.test.ts` | Tutar yuvarlama; senkron yalnızca bitmiş oturumlara kayıt açar, çoğaltmaz; tarife önceliği oturum+kişi > oturum > kişi > varsayılan, "900,50" kuruşa çevrilir, aynı kapsam üzerine yazar, silince bir alt seviyeye düşer; kapsamsız, bilinmeyen kişi, negatif tarife 422; ek eğitmen kaydı, katılımcı 422, aynı kişi ve bitmemiş oturum 409; ikinci onay ve ikinci ödeme 409; eğitmen tarife koyamaz/onaylayamaz; CSV başlığı ve "Ödendi" satırı, denetim. | geçti |

Tarayıcıda uçtan uca (headless Chrome, production build, ayrı PGlite): kapsamsız tarife alan hatası; kişi tarifesi bekleyenleri 900 TL'ye çeker; onaylanan satır tarife 1.200 TL'ye çıkınca 1.800 TL'de kalır; gerekçesiz düzeltme hatası, gerekçeli düzeltme 90 → 160 dk; onaylı satıra "düzeltme ekle" +15 dk / 225 TL ayrı satır; ödendi işaretleme; yardımcı eğitmen süresi 400 TL varsayılanla; kişi toplamları; CSV organizatöre 200, eğitmene 403, oturumsuza 401; eğitmen panelinde "Hakedişim" yalnızca kendi oturumları; eğitmen yönetim sekmesini göremez; 390 px'te taşma yok.

Açık not: Eğitim planlama (takvim, materyal) FEAT-12'de; SCR-24 şimdilik hakediş yüzü.

## 2026-12-09 · FEAT-06 kabul doğrulaması

Komut: `npm run typecheck && npx vitest run`. Sonuç: 24 dosya, 119 test, tümü geçti. Production build geçti.

| Kapsam | Test | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| AT-08 | `AT-08-expired-qr.test.ts` | Kod ayardaki süre (30 sn) kadar geçerli; 30. ve 31. saniyede 410, kayıt yazılmaz; uydurma/boş kod 410; ekran kodu yenilese de önceki kod kendi süresi bitene kadar geçerli. | geçti |
| AT-09 | `AT-09-duplicate-attendance.test.ts` | Aynı ya da yeni kodla ikinci okutma 409, tek satır; eş zamanlı iki okutmadan biri yazılır; `UNIQUE(session_id, user_id)` doğrudan eklemeyi de engeller; manuel işaretlenmiş kişinin QR okutması 409. | geçti |
| FR-08.1–08.4 | `attendance.test.ts` | Oturum: ters tarih ve etkinlikte eğitmen olmayan e-posta 422, eğitmen oturum açamaz; başka etkinliğin eğitmeni ve jüri kod üretemez; başka etkinliğin katılımcısı 403; başlangıçtan 15 dk sonra "geç"; manuel düzeltme geçmişe ve denetime yazılır, aynı duruma tekrar işaretleme geçmiş üretmez; devam oranı yalnızca bitmiş oturumları sayar, mazeret paydadan düşer, eşik ayardan; yoklamalı oturum silinemez. | geçti |

Tarayıcıda uçtan uca (headless Chrome, production build, ayrı PGlite): organizatör ters tarihli oturumda alan hatası alır, doğru oturumu ekler; eğitmen panelinde "Oturumlarım"; "Yoklamayı başlat" → QR SVG + geri sayan çubuk; katılımcı bağlantıyı açınca "Yoklaman alındı", ikinci açılışta "zaten alınmış"; girişsiz açılış girişe yönlendirir ve geri döner; jüri "katılımcısı değilsin"; 33 sn sonra aynı kod "süresi doldu"; eğitmen listesinde QR ile gelen görünür, manuel Gelmedi → Mazeretli "geçmiş (1)"; katılımcı panelinde devam oranı ve eşik uyarısı; jüri QR sayfasını göremez, eğitmen yönetim sekmesini göremez; 390 px'te QR, panel ve okutma sayfası taşmaz.

Bulunan ve düzeltilen: Drizzle bağlantılı alt sorgularda sütunu tablo adı olmadan yazdığı için sayımlar yanlış tabloya bakıyordu; ayrı gruplu sorgulara çevrildi.

Açık not: Girişsiz okutan katılımcı girişi 30 sn içinde bitiremezse kodun süresi dolar; ekrandaki yeni kodu okutması gerekir (sayfa bunu söyler). Eşik altı e-posta uyarısı FEAT-14'te.

## 2026-12-09 · FEAT-05 kabul doğrulaması

Komut: `npm run typecheck && npx vitest run`. Sonuç: 21 dosya, 106 test, tümü geçti. Production build geçti.

| Kapsam | Test | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| AT-02 | `AT-02-quota-lock.test.ts` | İki organizatör son yeri aynı anda verince biri 409 alır; onaylamış katılımcı kontenjandan sayılır; on paralel kabul isteğinde doluluk 5'te kalır. Kilit: `SELECT … FOR UPDATE` etkinlik satırı. PGlite tek bağlantılı olduğu için gerçek eş zamanlılık Postgres'te ayrıca doğrulanmalı. | geçti |
| AT-04 | `AT-04-email-failure.test.ts` | SMTP hata verirken kabul ve hesap korunur; e-posta 1 dk sonraya planlanır, vakti gelmeden denenmez, 5. denemede `failed`; jüri yeniden gönderemez; organizatör yeniden sıraya alır, taşıyıcı dönünce `sent`. | geçti |
| AT-05 | `AT-05-one-time-token.test.ts` | Ek: kabulde açılan hesap aktivasyondan önce giriş yapamaz; bağlantı bir kez şifre belirler, ikinci kullanım reddedilir; sonra giriş yapılır. | geçti |
| FR-05.1–05.5 | `admission.test.ts` | Kabul: hesap, katılımcı rolü, aktivasyon, son onay tarihi (ayar: 3 gün), denetim kaydı; şifreli eski kullanıcıya yeni aktivasyon yok; jüri ve başka etkinliğin organizatörü 403; yedek sırası artar; ret e-postası; "katılmıyorum" sıradaki yedeği davet eder, ikinci yanıt 409; süre geçince yanıt 409; süresi dolan davet düşer, yerine yedek davet edilir; asil listeyi uygula puansızlara dokunmaz, ikinci uygulama boş, arşiv 409. | geçti |

Tarayıcıda uçtan uca (headless Chrome, production build, ayrı PGlite): Kabul sekmesi; başarısız e-postayı yeniden dene → SIRADA; "2 kabul, 1 yedek: uygula" → doluluk 3/3; Lobi davetiye kartı; "Katılamıyorum" onay kutusu ister, sonra VAZGEÇİLDİ ve sıradaki yedek "Yedekten davet" ile kabul edilir; "Katılıyorum" → ONAYLADI; dolu kontenjana kabul "Kontenjan dolu"; aday kartından ret; jüri sayfayı göremez; 390 px'te Kabul ve Lobi taşmaz.

Açık not: Üretimde SMTP taşıyıcısı yok; e-postalar kuyrukta bekler, gönderilmiş sayılmaz (FEAT-22). Başarı mesajı form kaybolunca gösterilmez; durum değişikliği sayfada görünür.

## 2026-12-09 · FEAT-04 kabul doğrulaması

Komut: `npm run typecheck && npx vitest run`. Sonuç: 18 dosya, 91 test, tümü geçti. Production build geçti.

| Kapsam | Test | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| AT-03 | `AT-03-previous-rejection-priority.test.ts` | Önceki yıl reddedilen aday işaretlenir ve bonus alır (öğrenci no boşluklu yazılsa da eşleşir); önceki yıl kabul edilen ya da ilk kez başvuran bonus almaz; 2.–3. sınıf önceliği ayrı bonus olarak eklenir ve eşit puanlıların önüne geçirir; bonuslar yapılandırma merkezinden okunur; öncelik filtresi yalnızca bonuslu adayları döner. | geçti |
| AT-21 | `AT-21-github-outage.test.ts`, `github-requeue.test.ts` | GitHub kapalıyken başvuru alınır, iş kuyruğa girer; hata kaydedilir ve geri çekilmeyle yeniden planlanır; puanlama ve sıralama GitHub verisi olmadan çalışır; servis dönünce veri dolar; 5 denemeden sonra `failed`; geçersiz kullanıcı adı için iş açılmaz. "Yenile" işi olmayanı sıraya alır, başarısızı sıfırlar, yinelenen iş üretmez; jüri 403. | geçti |
| FR-04.1–04.5 | `review.test.ts` | Ağırlıklı puan iki değerlendiricinin ortalaması; değerlendirici diğerlerinin puanını görmez; kriter dışı/aralık dışı puan 422; jüri ve başka etkinliğin organizatörü 403; liste öğrenci no ve e-posta döndürmez; asil/yedek kontenjana göre ayrılır, puansız aday listeye girmez; CSV BOM + `;` + CRLF, formül enjeksiyonu `'` ile etkisiz, dışa aktarma denetim kaydına yazılır. | geçti |

Tarayıcıda uçtan uca (headless Chrome, production build, ayrı PGlite): 5 aday; canlı ağırlıklı puan (8/7/6 → 71) kaydedilir, yeniden açınca değerler ve not gelir, düğme "güncelle" olur; 11 puan alan hatasıyla reddedilir; sıralama toplam puana göre (önceki ret +5, 2-3. sınıf +10), ilk 3 ASİL rozeti; fakülte/öncelik/durum filtreleri ve boş durum; listede öğrenci no görünmez; CSV 200 (oturumsuz 401, jüri 403); başka etkinliğin organizatörü ve bozuk aday kimliği 404 içeriği alır; "GitHub verilerini yenile" bekleyen profilleri çeker; 390 px'te taşma yok.

Bulunan ve düzeltilen: "Yenile" yalnızca vakti gelmiş işleri çalıştırıyordu (`requeueGithub` eklendi); mobilde tablo başlığındaki `sr-only` öğesi sayfayı 756 px'e taşırıyordu (`.table-wrap` konumlandırıldı); beş yerde birincil düğme varyant sınıfı eksikti.

Açık not: Yetkisiz/yönlendirme yanıtları akışlı render nedeniyle HTTP 200 ile gelir, içerik doğru (giriş yönlendirmesi / 404). Arka plan işleri `after()` ile tetiklenir; üretimde `npm run jobs` zamanlanmış görev olarak çalıştırılmalı (FEAT-22).

## 2026-12-09 · FEAT-03 kabul doğrulaması

Komut: `npm run typecheck && npx vitest run`. Sonuç: 14 dosya, 71 test, tümü geçti. Production build geçti.

| Kapsam | Test | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| AT-20 | `AT-20-theme-isolation.test.ts`, `event-admin.test.ts` | Yeni sürüm yalnızca kendi etkinliğine bağlanır; kopyalanan etkinlik temayı v1 olarak alır, kaynak değişmez; arşiv teması kilitli. Tema izin listesi dışı anahtar, geçersiz font ve 4.5:1 altı kontrast reddedilir. | geçti |
| AT-15 | `AT-15-criteria-weights.test.ts`, `event-settings.test.ts` | Toplamı 99 olan kriter seti yapılandırma merkezinden kaydedilemez; 100 kaydedilir. | geçti |
| FR-20.1 | `event-settings.test.ts` | Kayıt yokken varsayılanlar; bölüm güncellemesi diğerlerini korur; tutarsız değer 422; başka etkinlik 403; arşiv 409; denetim kaydı bölüm adıyla. | geçti |
| FR-02.1–02.2 | `event-admin.test.ts` | Organizatör yalnızca kendi etkinliğini görür; slug çakışması 409; tarih sırası 422; arşivden çıkış ve başvurulu etkinliği taslağa alma 409; kopyalamada tarihler bir yıl kayar, alanlar/ayarlar/tema gelir, başvurular gelmez, kopyalayan organizatör olur. | geçti |

Tarayıcıda uçtan uca (headless Chrome, production build, ayrı PGlite): genel bilgi kaydı ve tarih hatası; hatalı aşama satırı ve düzeltilmiş kayıt; SSS kaydı vitrine düşer; düşük kontrastta yayımla düğmesi pasif; yeni tema (renk, Silkscreen, sade düzen) vitrinde uygulanır, eski sürüm yeniden yayımlanır; jüri toplamı canlı 99/100 ve sunucu reddi; takım min>max hatası; çift anahtarlı form alanı hatası; yeni alan başvuru formunda görünür; kopyalama taslak etkinliğe yönlendirir; başka etkinliğin organizatörü 404; 390 px'te taşma yok.

## 2026-12-09 · FEAT-02 kabul doğrulaması

Komut: `npm run typecheck && npx vitest run`. Sonuç: 12 dosya, 58 test, tümü geçti. Production build geçti.

| AT | Test dosyası | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| AT-01 | `tests/acceptance/AT-01-duplicate-application.test.ts` | Transkriptli akışa güncellendi; eş zamanlı mükerrer gönderimde reddedilenin dosyası depodan silinir. | geçti |
| AT-06 | `tests/acceptance/AT-06-transcript-access.test.ts` | Etkinliğin organizatörü, admin ve başvuru sahibi indirir (denetim kaydı yazılır); başka etkinliğin organizatörü, aynı etkinlikteki katılımcı/jüri/eğitmen 403; olmayan dosya 404. HTTP: oturumsuz 401, yetkisiz 403, yetkili 200 `application/pdf` + `attachment` + `no-store` + `CSP: sandbox`; içerik birebir aynı. | geçti |
| AT-19 | `tests/acceptance/AT-19-file-validation.test.ts` | .pdf uzantılı EXE, .exe uzantılı PDF, HTML, boş, kesik, 10 MB üstü, `/JavaScript`, `#xx` kaçışlı JavaScript, `/Launch`, gömülü dosya, sıkıştırılmış akışa gizlenmiş JavaScript ve sıkıştırma bombası reddedilir; zararlı dosyalı başvuruda depoya, `files` ve `applications` tablolarına hiçbir şey yazılmaz. | geçti |

Birim: `application-form.test.ts` (dinamik alanlar: zorunlu, seçenek dışı değer, `javascript:` bağlantısı, tanımsız anahtarların atılması; KVKK rızası; başvuru dönemi dışı 409; Lobi belirteci yalnızca özet olarak saklanır, durum telefon/öğrenci no döndürmez).

Tarayıcıda uçtan uca (headless Chrome, production build, ayrı PGlite ve dosya klasörü): boş adımda ileri gidilmez; 4 adım + PDF yükleme + özet; gönderimde Lobi "Karakterin oluşturuldu"; sahte belirteçte boş durum; mükerrer başvuruda uyarı ve alanlar korunur; zararlı PDF'te 2. adım açılır, odak dosya alanında, sınıf seçimi korunur; 390 px'te form ve Lobi taşmaz. Depoda yalnızca kabul edilen başvurunun dosyası var (izin 0600).

Açık not: PDF taraması bilinen etkin içerik anahtarlarını ve Flate akışlarını kapsar; üretimde ek olarak antivirüs taraması (ClamAV vb.) FEAT-22 kapsamında değerlendirilecek.

## 2026-12-09 · FEAT-01 kabul doğrulaması

Komut: `npm run typecheck && npx vitest run`. Sonuç: 9 dosya, 32 test, tümü geçti. Production build geçti.

| AT | Test dosyası | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| AT-05 | `tests/acceptance/AT-05-one-time-token.test.ts` | Tüketim tek koşullu `UPDATE … WHERE used_at IS NULL AND expires_at > now() RETURNING`; ikinci kullanım 410 ve şifre değişmez; eş zamanlı iki kullanımdan tam biri başarılı; süresi dolmuş ve yanlış amaçlı belirteç reddedilir; geçersiz şifre belirteci harcamaz. DB'de yalnızca SHA-256 özeti var. | geçti |
| AT-07 | `tests/acceptance/AT-07-event-scoped-access.test.ts` | 2027 organizatörü 2026 başvurularında 403; katılımcı 403; admin okur. Atanmamış role geçiş 403. Pasifleştirilen kullanıcının oturumları silinir ve giriş yapamaz. | geçti |

Birim: `password.test.ts` (Argon2id, politika), `auth-login.test.ts` (genel hata mesajı, 5 hatada 15 dk kilit ve kilidin açılması, 7 günlük oturum, çıkış), `seed-demo.test.ts`.

Tarayıcıda uçtan uca (headless Chrome, production build, ayrı PGlite klasörü): yanlış şifre genel uyarı; aktivasyon formu, zayıf şifre alan hatası, başarıda /panel; aynı bağlantı ikinci kez "geçersiz" boş durumu; çıkış sonrası /panel → /giris; jüri 2027 → 2026 rol değişimi; jüri için /yonetim/kullanicilar 404; admin `next` yönlendirmesi; pasifleştirme ve pasif kullanıcının girişinin reddi; production'da /dev/posta 404; mobil 390 px taşma yok.

Açık not: PGlite tek bağlantılı olduğundan eş zamanlılık testleri yerelde sıralı çalışır; CI Postgres'te tekrar edilecek.


## 2026-12-08 · FEAT-00 kabul doğrulaması

Ortam: Node 24, Vitest 4, bellek içi PGlite (PostgreSQL 17 WASM). Komut: `npx vitest run`. Sonuç: 4 dosya, 16 test, tümü geçti.

| AT | Test dosyası | Denetim notu | Sonuç |
| --- | --- | --- | --- |
| AT-01 | `tests/acceptance/AT-01-duplicate-application.test.ts` | Gerçek DB kısıtı `UNIQUE(event_id, student_no)`; farklı e-posta/adla ikinci başvuru 409, tabloda tek satır. Eş zamanlı iki gönderim `Promise.allSettled` ile; PGlite tek bağlantılı olduğu için yerelde sıralı çalışır, CI'da Postgres ile tekrar edilecek. | geçti |
| AT-15 | `tests/acceptance/AT-15-criteria-weights.test.ts` | Toplam ≠ 100, kesirli, negatif ve boş liste reddedilir. İş kuralı birim seviyesinde; jüri kriteri kaydetme servisi (FEAT-11) bu fonksiyonu çağırmalı. | geçti |
| AT-20 | `tests/acceptance/AT-20-theme-isolation.test.ts` | Yeni sürüm yalnızca kendi etkinliğine bağlanır; arşiv etkinliğinin `current_theme_id`'si ve tema satırı birebir aynı; v1 satırı değişmedi; başka etkinliğin organizatörü 403. | geçti |

Kısmi kapsam: AT-07 ve AT-18 için `can()` birim testleri var (`tests/unit/can.test.ts`); entegrasyon testleri FEAT-01 ve FEAT-07'de yazılacak.

Elle kontrol (görsel, test kapsamı dışı): SCR-01 masaüstü 1440×900 ve mobil 390×844 ekran görüntüleriyle kontrol edildi; yatay taşma yok (`scrollWidth = 390`).

## 2026-12-26 · Başvuru akışı (canlı + yerel), Teknokent programı, ışıksız hero, her sayfada Dino

- **Başvuru, canlı (kayıt oluşturmadan):** `/basvuru` dört adım (KİMLİK, OKUL, YETENEKLER, ONAY) açılıyor; boş alan, AGNO biçimi (5,10 reddedildi), transkriptsiz ve kategorisiz "İleri" adımı geçmiyor; 10 fakülte, 35 bölüm önerisi, etkinliğe özel zorunlu alan (`laptop`) doluyor; özet ve "Geri" seçimleri koruyor. BAÜN dışı e-postayla gönderim sunucuda reddedildi, hatalı alanın adımı açıldı; doğrulama dosya kaydından önce olduğu için canlıda kayıt oluşmadı. Mobil 390 px taşma yok, konsol hatası yok.
- **Başvuru, yerel üretim derlemesi (uçtan uca):** gerçek gönderim → `/lobi/basvuru?...&yeni=1` "KARAKTERİN OLUŞTURULDU!"; takip bağlantısı e-postayı doğruladı; organizatör adaylar listesinde gördü (GitHub verisi çekildi), transkript indirildi (200, application/pdf), öğrencilik onaylandı, kabul edildi; adayın "Katılıyorum" yanıtıyla durum **KATILIM ONAYLANDI**.
- **Teknokent programı (`seedProgramDemo`, `tests/unit/seed-program.test.ts`):** 2027 etkinliği bauntek.com.tr "Oyun Geliştirme Kampı + GameJam 2026" yapısına göre: 24 kontenjan (16 yazılımcı + 8 tasarımcı), 3 kişilik takımlar (en az 1 tasarımcı), 7 aşama, 8 eğitim oturumu ve eğitmenler, kurallar, Teknokent Ön Kuluçka Merkezi; tarihler 2027'ye kaydırıldı. Var olan veritabanında bir kez çalışır (ikinci çalıştırma atlar). Ana sayfada "Kamp programı" bölümü ve altbilgide Teknokent iletişim bilgisi.
- **Hero:** kampüs sahnesinin ışıkları (3B diorama: yanıp sönen pencereler, ateş böcekleri) kaldırıldı; sahne sabit piksel resim olarak görünüyor.
- **Dino her sayfada:** kök yerleşimde yaşar, sayfa değişince kaldığı ekran konumundan yeni sayfanın ilk başlığına zıplar; kaydırdıkça iner, en altta sayfanın alt ortasında durur (ana sayfa, /oyunlar, mobil /oyunlar ölçüldü). Kısa sayfada başlıkta kalır. Hareket kapalıyken gizli.
- **Kontrol:** typecheck temiz, `next build` geçti, 62 dosya / 307 test geçti.

## 2026-12-26 · GitHub değerlendirmesi: takipçi yerine katkı takvimi

- Aday GitHub özetinden takipçi sayısı çıkarıldı (alınmıyor, saklanmıyor). Yerine açık repo sayısı ve profildeki katkı takvimi ("yeşil kareler"): son bir yıldaki katkı sayısı ve aktif gün sayısı. Migrasyon `0024_github_contributions` (drizzle-kit: şema ile birebir).
- Gerçek GitHub'dan deneme: octocat 8 repo / 0 katkı; torvalds 13 repo / 4.105 katkı, 363 aktif gün. Katkı sayfası okunamazsa profil yine kaydedilir, alanlar boş kalır (`tests/unit/github-contributions.test.ts`); GitHub kesintisi AT-21 ile.
- Kontrol: typecheck temiz, `next build` geçti, 63 dosya / 310 test geçti.

## 2026-12-26 · Ödev 27: "eğitim aşamasında" örnek etkinlik (DINO JAM 2026)

- `seedTrainingDemo` (`tests/unit/seed-training.test.ts`): 2026 etkinliği yayında, sabit tarihli eğitim kampı aşamasında (1 Ara 2026 – 14 Şub 2027; GameJam 20–22 Şub 2027). 12 uydurma katılımcı + demo katılımcı (onaylı başvuru, jam rolü), demo organizatör ve eğitmen bu etkinlikte de görevli, giriş yapamayan bir yardımcı eğitmen. 8 cumartesi oturumu; ilk üçünde yoklama (geldi/geç/mazeretli/mazeretsiz, QR ve elle), bir değişiklik geçmişi, soru-cevap, değerlendirme, bağlantı materyalleri. Ücret tarifeleri bağımsız; hakediş onay ve ödeme gerçek servislerle (`approveWork`, `markPaid`, denetim kaydıyla).
- Tarayıcı (yerel üretim derlemesi): katılımcı paneli "DÜNYA 2-1 · Eğitim kampı", görev listesi 3/8 tamamlandı, devam %100; eğitmen panelinde oturumlar ve QR; oturum detayında materyal ve soru-cevap; organizatör Eğitim (8 oturum), Yoklama (13 katılımcı, 3 kişi %70 eşiği altında), Hakediş (bekleyen 9.000 TL, onaylı 12.750 TL, ödenen 13.500 TL). Hata ve konsol hatası yok. Vitrin ve başvuru formu 2027'de kaldı.
- Kontrol: typecheck temiz, `next build` geçti, 64 dosya / 311 test geçti.

## 2026-12-27 · AGNO ve GitHub puanı, otomatik transkript kontrolü

- **Puanlama:** AGNO katkısı varsayılan 20 puan (4,00 = +20), GitHub katkısı varsayılan 10 puan (`githubPoints`, `tests/unit/github-contributions.test.ts`). İkisi de Yapılandırma merkezi → Seçim'den değiştirilebilir. "Yalnızca öncelikliler" filtresi AGNO/GitHub bonusuyla şişmesin diye sınıf önceliği ve önceki ret işaretine bağlandı (AT-03 bu değişiklikle yakalandı ve düzeltildi).
- **Transkript (`tests/unit/transcript-check.test.ts`, `tests/unit/seed-demo.test.ts`):** büyük harfli "BALIKESİR ÜNİVERSİTESİ", birden çok dönem AGNO'su (sonuncusu alınır), "Genel Not Ortalaması" etiketi, metinsiz PDF; elle üretilmiş gerçek PDF `unpdf` ile okundu. Demo transkriptleri metinli PDF'e çevrildi; eski veritabanındaki metinsiz demo transkriptleri bir kez yenilenir.
- **Yerel üretim derlemesi:** organizatör olarak aday listesinde AGNO bonusları görüldü; Ece Yıldırım kartında "✓ 3,52, beyanla aynı", Kerem Öztürk kartında "⚠ 2,11, beyan 2,31", okul ve öğrenci no ✓.
- Gerçek bir BAÜN OBS transkriptiyle denenmedi; etiketler tahmine dayalı.
