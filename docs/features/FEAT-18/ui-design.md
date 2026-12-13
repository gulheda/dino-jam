# FEAT-18 UI: SCR-02 Piksel Kampüs Haritası

Yüzey: Vitrin. Konsept C (keşif).

- Başlık "PİKSEL KAMPÜS HARİTASI" ve kısa yönerge: "Ok tuşları / WASD ile yürü, kapıda Enter'a bas ya da bir yere tıkla."
- Sol (geniş ekranda): harita.
  - Yukarıdan bakışlı, 20×12 karo; afişteki binaların küçük piksel karşılıkları, token renkleri.
  - Kapı karolarında yanıp sönen neon işaret.
  - Dino kapıya varınca haritanın üstünde `HudCard` açılır: başlık, canlı bilgi satırı, bağlantılar ("Enter: git"). Girişe kapalı bağlantılar "Giriş gerekir" rozetiyle gösterilir.
- Sağ: "Haritasız gezin" düz listesi. Her kapı, aynı bağlantılarla.
- Mobil: harita tam genişlikte, liste altında. Dokunmatik ekranda yön düğmeleri (▲◀▶▼) yer alır.
- Durumlar:
  - yayında etkinlik yoksa Saat Kulesi kartı "Yeni etkinlik yakında" der;
  - Park kilitli: "Medya duvarı yakında açılacak";
  - hata ve yükleniyor için genel ekranlar.
- Erişilebilirlik:
  - harita `role="application"` ve `aria-describedby` ile yönergeyi okutur;
  - `aria-live="polite"` bölgesi "Saat Kulesi kapısındasın" gibi duyurular yapar;
  - odak halkası görünür;
  - canvas `aria-hidden`; metin karşılığı listede.
