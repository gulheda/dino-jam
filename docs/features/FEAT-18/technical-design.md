# FEAT-18 Piksel Kampüs Haritası: teknik tasarım

## 1. Kapsam

- SCR-02 (Vitrin, Konsept C), route `/harita`.
- İlgili gereksinimler:
  - FR-02.5: yayındaki etkinliğin bilgisi veritabanından gelir;
  - FR-18: harita üzerindeki arşiv kapısı;
  - NFR erişilebilirlik: harita bir kısayoldur, tek yol değildir.
- Kabul testi yok. Tasarım dokümanına göre harita yürüyüşü görsel/etkileşim parçasıdır ve elle doğrulanır. Veri servisi ve yol bulma birim testle doğrulanır.

## 2. Veri

Yeni tablo yok. `getMapData(db, now)` (`src/server/services/campus-map.ts`) yalnızca vitrin bilgisi döner:
- yayındaki etkinlik ve aktif bölüm;
- sıradaki tarih;
- son herkese açık duyuru;
- eğitim oturumu sayısı;
- yayındaki oyun sayısı;
- sonuç açıklandı mı (FR-13.3 kuralı);
- arşiv yılları.

Kişisel veri ve yarışma teması (AT-11) dönmez. Vitrin okuması olduğu için oturum gerekmez ve `can()` çağrılmaz.

## 3. Harita modeli (`src/lib/campus-map.ts`, saf TS)

- 20×12 karo. Binalar dikdörtgen engellerdir; her binanın yürünebilir tek bir kapı karosu vardır.
- Kapılar:
  - Saat Kulesi: takvim, geri sayım, duyurular;
  - BAÜN: eğitim;
  - Teknokent: jam, takımlar, oyunlar, sonuçlar;
  - Park: medya duvarı, FEAT-20 ile açılır, o zamana kadar kilitli;
  - Arşiv kapısı.
- `findPath(from, to)`: 4 yönlü BFS. Engel karosuna tıklanırsa en yakın yürünebilir karo hedeflenir.
- `step(pos, dir)`: harita dışına ve engele adım atılmaz.

## 4. İstemci (`CampusMap`)

- Çizim: canvas, piksel karo; renkler CSS tokenlarından okunur.
- Dino: DOM içinde `Dino` bileşeni (yürürken `run`, dururken `idle`).
- Klavye: harita odaktayken ok tuşları ve WASD bir karo yürür, Enter kapıdaki ana bağlantıya gider. Sayfa kaydırması engellenir.
- Fare/dokunma: karoya tıklayınca yol bulunur ve karo karo yürünür.
- Hareket kapalıysa Dino doğrudan hedefe konur.
- Kapı karosunda `HudCard` açılır (başlık, canlı bilgi, bağlantılar). `aria-live` bölgesi konumu duyurur.
- Haritanın yanında aynı bağlantıların düz listesi her zaman sunucu tarafında çizilir. JS yoksa da çalışır.
