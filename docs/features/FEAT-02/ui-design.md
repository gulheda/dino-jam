# FEAT-02 · UI tasarımı

Tarih: 2026-12-09 · Skill: ui-design (feature) · Kaynak: code

## SCR-05 Başvuru formu — Lobi, Konsept B: "karakter oluşturma"

`/basvuru`. Tek sütun, en fazla 640 px, mobilde tek elle kullanılır (alanlar tam genişlik, düğmeler altta, en az 44 px).

Üstte `ProgressBar` "KARAKTER OLUŞTUR · ADIM n/4" ve dört adım rozeti. Adımlar:

| Adım | Başlık | Alanlar |
| --- | --- | --- |
| 1 | KİMLİK | Ad soyad, öğrenci no, BAÜN e-posta, telefon |
| 2 | OKUL | Fakülte, bölüm, sınıf (select 1–6), transkript (PDF, ≤ 10 MB) |
| 3 | YETENEKLER | GitHub (isteğe bağlı), motivasyon (sayaçlı textarea), etkinliğin dinamik alanları |
| 4 | ONAY | Özet kartı, KVKK açık rıza kutusu, "Başvuruyu gönder" |

Davranış:
- Adımlar istemcide gösterilir/gizlenir; tek `<form>` tek gönderim. "İleri" mevcut adımdaki alanları tarayıcı doğrulamasıyla (`reportValidity`) kontrol eder; asıl doğrulama sunucuda.
- Sunucu hatası dönünce hatalı alanın bulunduğu ilk adım açılır, alan hatası `aria-describedby` ile bağlıdır, genel uyarı `role="alert"`.
- JS kapalıysa tüm adımlar alt alta görünür (ilerleyici geliştirme).
- Dosya seçilince ad ve boyut gösterilir; 10 MB üstü istemcide de uyarılır.

Durumlar:
- Yükleniyor: gönder düğmesi "Yükleniyor…" + `aria-busy`.
- Boş: başvuru dönemi kapalı → Dino look + "Başvuru dönemi şu an kapalı" + açılış tarihi + ana sayfa düğmesi.
- Hata: yukarıdaki gibi. Güvenlik/dosya hatalarında Dino şaka yapmaz.
- Başarı: Dino jump + "Karakterin oluşturuldu!" + Lobi bağlantısı (e-postaya da gönderildi) + "Bağlantıyı sakla" notu.

## SCR-06 Başvuru durumu — Lobi

`/lobi/basvuru?k=`. `HudCard` "BAŞVURU #kısa-id" + `StatusBadge` (BEKLİYOR / İNCELENİYOR / KABUL / YEDEK / RET). Altında 4 adımlı yol (Gönderildi → İnceleme → Sonuç → Katılım onayı), bulunulan adım neon. Sonuç tarihi etkinlik aşamasından ("Seçim ve kabul") gelir. Katılım onayı düğmesi FEAT-05'te açılır; şimdilik bilgi metni.
Geçersiz bağlantı: Dino look + "Bu takip bağlantısı geçersiz."

## Manifest

SCR-05 → `/basvuru` kodlandı; SCR-06 → `/lobi/basvuru` kodlandı (katılım onayı FEAT-05).
