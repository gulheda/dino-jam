# FEAT-01 · UI tasarımı

Tarih: 2026-12-09 · Skill: ui-design (feature) · Kaynak: code

## SCR-04 Kimlik ekranları — Vitrin, Konsept B

Ortak düzen ("AuthShell"): solda hero sahnesinin üç katmanı (`scene-back/front/floor.png`, masaüstünde 1.5×, ≥1500×900 ekranda 2×, mobilde 0.6×), zemine oturur ve sütun dar ise yanlardan eşit kırpılır; Dino zeminde; sağda tek `HudCard` form. Mobilde sahne şeridi üstte (~265 px), form tam genişlik. Üst menü (`TopBar`) görünür.

| Route | Başlık (display) | Alanlar | Birincil eylem | Dino |
| --- | --- | --- | --- | --- |
| `/giris` | GİRİŞ | E-posta, şifre | `PixelButton` "Giriş yap" | idle; hata durumunda scratch |
| `/sifremi-unuttum` | ŞİFREMİ UNUTTUM | E-posta | "Bağlantı gönder" | look |
| `/sifre-sifirla?t=` | YENİ ŞİFRE | Yeni şifre ×2 | "Şifreyi kaydet" | idle |
| `/aktivasyon?t=` | HESABINI AÇ | Yeni şifre ×2 | "Hesabımı aç" | jump (başarı anı) |
| `/sifre-degistir` | ŞİFRENİ YENİLE | Mevcut, yeni ×2 | "Şifreyi değiştir" | idle |

Durumlar:
- Yükleniyor: gönderimde düğme `disabled` + "Kontrol ediliyor…" (useFormStatus).
- Hata: kartın üstünde `alert--error` (`role="alert"`), alan hataları `aria-describedby` ile alana bağlı. Kritik/güvenlik mesajlarında Dino şaka yapmaz: düz metin ("E-posta veya şifre hatalı.", "Çok fazla deneme. 15 dakika sonra tekrar dene.").
- Geçersiz/süresi dolmuş bağlantı: form yerine boş durum — Dino look + "Bu bağlantı geçersiz ya da kullanılmış." + "Yeni bağlantı iste" düğmesi.
- Başarı (sıfırlama isteği): "E-posta adresin kayıtlıysa bağlantı gönderdik." (kullanıcı varlığı sızdırılmaz).

Klavye: ilk alan otomatik odak değil (ekran okuyucu başlığı okur); Enter gönderir. `autocomplete`: `email`, `current-password`, `new-password`. Şifre politikası yardım metni alanın altında: "En az 10 karakter, harf ve rakam".

## /panel iskeleti — Konsept B (SCR-07'nin kabuğu)

- HUD çubuğu: "KARAKTER SEÇ" (`select`: etkinlik · rol), kullanıcı adı, "Çıkış".
- İçerik: "Hoş geldin, {ad}" + aktif rolün kartı (`HudCard`, badge = rol), rolü olmayan kullanıcı için boş durum: Dino look + "Henüz bir etkinlikte rolün yok."
- Admin için "Ana bilgisayar → Kullanıcılar" bağlantısı.

## SCR-30 Kullanıcı yönetimi — Ana bilgisayar, Konsept B

`/yonetim/kullanicilar` (yalnızca admin; değilse 404). Tablo: ad, e-posta, durum (`StatusBadge` active/locked), roller (etkinlik · rol rozetleri), eylemler: "Pasifleştir/Aktifleştir" (onay diyaloğu yerine düğme metni sonucu açıkça yazar), "Rol ata" formu (kullanıcı, etkinlik, rol). Boş durum: Dino look. Mobilde tablo yatay kaydırılır.

## Manifest

SCR-04 → `/giris` kodlandı; SCR-30 → `/yonetim/kullanicilar` kodlandı.
