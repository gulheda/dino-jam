# FEAT-07 · Ekranlar

## SCR-24 Hakediş (Kontrol odası)
Route: `/yonetim/etkinlikler/[id]/hakedis`, sekme adı "Hakediş". Sade finans tablosu: oyun dili ve Dino yok. Para tutarları `tr-TR` biçiminde ve sağa hizalı yazılır, örneğin `1.250,00 TL`.

**Özet:** üç sayaç kartı: Bekleyen (tahmini), Onaylı, Ödenen.

**Tarifeler:**
- Varsayılanlar ayarlardan gelir: eğitmen ve yardımcı eğitmen saat ücreti. Yanında Yapılandırma merkezine bağlantı var.
- Özel tarifeler tablosu: kapsam (kişi, oturum ya da ikisi), saat ücreti ve "Sil" düğmesi.
- Yeni tarife formu: e-posta, oturum ve saat ücreti (TL). E-posta ile oturum isteğe bağlıdır ama en az biri girilmelidir.

**Süre kayıtları:**
- Tablo sütunları: oturum, kişi, rol, plan (dk), gerçekleşen (dk), saat ücreti, tutar, durum.
- Bekleyen satırda:
  - "Düzelt" açılır bölümü: dakika ve gerekçe girilir.
  - "Onayla" düğmesi.
- Onaylı satırda:
  - "Ödendi" düğmesi.
  - "Düzeltme ekle" bölümü: yeni dakika ve gerekçe girilir; fark ayrı bir satır olarak eklenir.
- Düzeltme satırları ilgili kaydın altında girintili ve "DÜZELTME" rozetiyle görünür.

**Ek eğitmen formu:** oturum, e-posta ve dakika.

**Kişi toplamları tablosu** ve "CSV indir (Excel)" bağlantısı.

**Durumlar:**
- Boş: "Henüz biten oturum yok. Oturum bitince eğitmenin süresi burada onay bekler."
- Hata: Alert.
- Başarı: Alert.

**Erişilebilirlik:** tutar hücrelerinde para birimi metin olarak yazılır. "Onayla" düğmesi kişi ve oturum adını `sr-only` metin olarak taşır.

## Panel · Hakedişim (Usta)
- Toplamlar: bekleyen, onaylı, ödenen.
- Son kayıtların listesi: oturum, dakika ve tutar.
- Yalnızca kendi kayıtları görünür.
