# FEAT-16 UI: SCR-19 Arşiv

Yüzey: Vitrin. Konsept: A (piksel kampüs) + C (oyun haritası: "arşiv kapısı", "kayıtlı oyunlar").

## /arsiv (liste)

- Başlık "ARŞİV KAPISI", alt metin "Kayıtlı oyunlar: her yıl kendi temasıyla saklanır."
- Yıl filtresi: "Tümü" ve her yıl için bir bağlantı çipi (`?yil=`). Etkin çip `aria-current="page"`.
- Kartlar (`HudCard`): her kart kendi etkinliğinin temasını taşır (`themeStyle`). İçerik: yıl, ad, slogan, "N takım · N oyun" ve "Kaydı aç" bağlantısı.
- Durumlar: yükleniyor (Dino koşar, genel `loading.tsx`), boş (Dino etrafa bakar + "Açılış sayfasına dön"), hata (genel `error.tsx`, Dino baş kaşır), başarı (liste).

## /arsiv/[slug] (etkinlik sayfası)

Sayfanın tamamı etkinliğin kendi tema sürümüyle boyanır. Bölümler sırayla:

1. Başlık: `ARŞİV · YIL`, etkinlik adı, slogan.
2. İstatistikler: HUD sayaç kartları (başvuru, katılımcı, takım, oyun, halk oyu, eğitim oturumu).
3. Hall of Fame: kürsü ilk üç (zıplayan Dino + kupa) ve ödüller; "Tam sıralama" bağlantısı `/sonuclar/[slug]`'a gider. Sonuç yoksa Dino etrafa bakar ve "Bu etkinlikte sonuç açıklanmadı." yazar.
4. Kayıtlı oyunlar: yayındaki oyun kartları `/oyunlar/[id]`'ye bağlanır. Oyun yoksa boş durum gösterilir.
5. 7 dünya: tamamlanmış bölümler tarihleriyle listelenir.

Klavye ve ekran okuyucu:
- Bölümler `section` + `aria-labelledby` ile işaretlenir.
- İstatistikler `dl` olarak yazılır.
- Kürsü sırası `sr-only` metinle okunur.

Mobil: kartlar tek sütuna düşer; istatistikler iki sütun olur.
