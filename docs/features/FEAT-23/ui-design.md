# FEAT-23 Ekranlar

**SCR-05 Başvuru.** 4 adımlık sihirbaz korunur.
- "OKUL" adımı:
  - fakülte seçimi ayardaki listeden yapılır;
  - bölüm yazılırken liste önerisi çıkar;
  - AGNO alanı ondalık klavye açar ve "3,25" biçiminde yazılır.
- "YETENEKLER" adımı:
  - kategori seçimi zorunludur;
  - GitHub, portfolyo, deneyim, teknolojiler ve motivasyon isteğe bağlıdır.
- Onay adımındaki özete AGNO ve kategori de eklenir.

**SCR-06 Lobi.**
- Durum kartında iki doğrulama satırı görünür: e-posta ve öğrencilik.
- Başvuru penceresi açıkken "Başvurumu güncelle" düğmesi çıkar.
- Düğme `/lobi/basvuru/duzenle` sayfasını açar. Bu sayfa tek parça bir formdur; transkript yüklemek isteğe bağlıdır.
- Boş durum: geçersiz bağlantı. Hata durumu: başvuru artık güncellenemez.

**SCR-22 Aday değerlendirme.**
- Yeni süzgeçler: kategori ve en düşük AGNO. Yeni sıralama: AGNO.
- Tabloya AGNO sütunu eklenir. AGNO katkısı bir rozetle gösterilir.
- Doğrulanmamış aday için "E-POSTA DOĞRULANMADI" ya da "ÖĞRENCİLİK ONAYI BEKLİYOR" rozeti çıkar.

**SCR-22 Aday kartı.**
- AGNO ve kategori satırları eklenir.
- "Doğrulama" kartı eklenir. Öğrenciliği onaylamak için "Transkripti inceledim" kutusunun işaretlenmesi gerekir.
- Deneyim, teknolojiler, portfolyo ve motivasyon tek bir kartta gösterilir.
- Karar formunda gerekçe alanı zorunludur. Reddetmek için ayrıca onay kutusu işaretlenir.

**SCR-29 Ayarlar.**
- Seçim sekmesine "AGNO katkısı" alanı eklenir.
- Yeni "Fakülte ve bölüm" sekmesi eklenir.

**Etkinlik editörü.** Programcı ve tasarımcı kontenjanı alanları eklenir.
