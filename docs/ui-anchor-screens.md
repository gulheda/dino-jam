# Çapa ekranlar (ui-design, anchor modu)

Tasarım sistemi bu üç ekranda doğrulanır. Kaynak: kod (`source: "code"`); superdesign oturumu açılınca varyant karşılaştırması eklenecek.

## SCR-01 Açılış — Vitrin, Konsept A, route `/`

**Bölgeler (yukarıdan aşağı)**
1. "İçeriğe atla" bağlantısı → `#icerik`.
2. Üst menü (sabit): DINO JAM logosu, Etkinlik · Harita · Oyunlar · Arşiv · Sertifika Doğrula · Giriş; `Preferences` (tema + HAREKET). Mobilde "INDEX" açılır menüsü.
3. Hero (`ParallaxScene`, 100svh): 5 katman — 1) gökyüzü gradyanı + `StarField`, 2) `PixelRain`, 3) `SkylineBack` (Saat Kulesi + BAÜN), 4) `SkylineFront` (Teknokent + ağaçlar), 5) `CircuitFloor`. `Dino` (128 px, idle) zeminde ortada; kaydırırken run pozuna geçer ve zemin boyunca ilerler.
4. Logo bandı: büyük "DINO JAM" (display), etkinlik adı + tagline, "▼ KAYDIR" ipucu.
5. PRESS START: `Countdown` (sıradaki tarih, sunucu saati) + `PixelButton primary` "PRESS START" → `/basvuru`; başvuru kapalıysa düğme yerine durum metni.
6. ŞU AN OYNANIYOR: duyurular ve arşiv etkinlikleri, yatay kayan şerit (hareket kapalıysa statik, kaydırılabilir liste).
7. Bölüm haritası: 7 `HudCard` ("DÜNYA 1-1 Başvuru" …). Durum tarihlerden hesaplanır: `done`, `active` (neon kenarlık + üstünde Dino 32 px), `upcoming`.
8. Alt bilgi: arşiv yılları, BAÜN · Balıkesir Teknokent.
9. `DinoGuide`: "Selam, ben Dino! Başvuru için PRESS START'a bas."

**Durumlar**
- Yükleniyor: sunucu render; bölüm haritası `loading.tsx` içinde koşan Dino.
- Boş (yayında etkinlik yok): hero korunur, "Şu an açık etkinlik yok" + Dino look + "Arşive göz at" düğmesi.
- Hata: `error.tsx`, Dino scratch + "Tekrar dene".
- Başarı: yok (salt okunur ekran).

**Klavye / ekran okuyucu**: Sahne `role="img"` ve tek açıklama ("Balıkesir kampüs sahnesi: Saat Kulesi, BAÜN binası, Teknokent ve Dino"). Dekoratif katmanlar `aria-hidden`. Sayaç `role="timer"`, saniyelik değişim duyurulmaz (aria-live yok).

**Mobil**: hero 100svh, menü INDEX'e daralır, bölüm haritası tek kolon, PRESS START tam genişlik ve başparmak bölgesinde.

## SCR-02 Piksel Kampüs Haritası — Vitrin, Konsept C, route `/harita`

Yukarıdan bakışlı ızgara (20×12 karo). Kapılar: Saat Kulesi (takvim, duyurular), BAÜN (eğitim), Teknokent (jam, takımlar, galeri, sonuçlar), Park (medya duvarı), Arşiv kapısı. Dino ok tuşları/WASD/tıklama ile yürür; kapıya gelince `HudCard` açılır, Enter ile gider. Haritanın yanında her zaman aynı bağlantıların düz listesi (harita tek yol değildir). Durum: kodlandı (FEAT-18, 2026-12-13); Park kapısı medya duvarı (FEAT-20) gelene kadar kilitli.

## SCR-07 Oyuncu paneli — Oyuncu, Konsept B, route `/panel`

Kabuk: sol "envanter" menüsü, üst HUD çubuğu (etkinlik, aktif aşama, zil, tema, profil). İçerik: 4 `ProgressBar` (başvuru durumu, devam oranı, yaratıcı girdi, teslim), "Sıradaki görev" `HudCard`, takım kartı, son duyurular. Boş durum: "Henüz takımın yok" + Dino look. Başarı: "BAŞARIM AÇILDI" DinoToast. Durum: kodlandı (FEAT-19, 2026-12-13); katılımcı rolünde gösterilir, diğer rollerin paneli rol kartlarıyla kalır.
