import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { HudCard } from "@/components/ui/HudCard";
import { getDb } from "@/server/db/client";
import { publicStoragePolicy } from "@/server/services/operations";

export const metadata: Metadata = { title: "Veri saklama politikası" };
export const dynamic = "force-dynamic";

/** Ödev 24: depolama kotası, veri saklama ve silme politikası. Süreler etkinlik ayarlarından gelir. */
export default async function DataPolicyPage() {
  const p = await publicStoragePolicy(await getDb());
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner policy">
          <p className="eyebrow">KVKK · Veri saklama</p>
          <h1 className="auth__title">VERİ SAKLAMA POLİTİKASI</h1>
          <p>DINO JAM yalnızca kampı yürütmek için gereken veriyi tutar ve süresi dolanı kendiliğinden siler.{p.eventName && ` Aşağıdaki süreler ${p.eventName} için geçerlidir.`}</p>
          <HudCard title="Ne kadar saklıyoruz?">
            <dl className="kv">
              <div><dt>Transkript (PDF)</dt><dd>Jam bitiminden {p.transcriptRetentionDays} gün sonra dosya silinir. Başvurudaki AGNO ve doğrulama kaydı kalır.</dd></div>
              <div><dt>Reddedilen ya da gizlenen medya</dt><dd>Moderasyon kararından {p.mediaRetentionDays} gün sonra silinir.</dd></div>
              <div><dt>Onaylı medya ve oyunlar</dt><dd>Etkinlik arşivinde kalır. Paylaşan kişi kendi paylaşımını her zaman kaldırabilir; etiketlenen kişi etiketini kaldırabilir.</dd></div>
              <div><dt>Sertifikalar</dt><dd>Doğrulanabilmesi için kalıcıdır; iptal edilen belge "geçersiz" görünür.</dd></div>
              <div><dt>Denetim kaydı</dt><dd>Kim neyi ne zaman yaptı; kişisel veri (telefon, öğrenci no, dosya içeriği) yazılmaz.</dd></div>
            </dl>
          </HudCard>
          <HudCard title="Kotalar">
            <dl className="kv">
              <div><dt>Medya duvarı</dt><dd>Kişi başı {p.mediaQuotaMb} MB; fotoğraf en çok 10 MB, video en çok 50 MB.</dd></div>
              <div><dt>Oyun</dt><dd>Takım başı {p.gameQuotaMb} MB (tüm sürümler, kapak, ekran görüntüleri, video); tek paket en çok 50 MB.</dd></div>
              <div><dt>Transkript</dt><dd>Yalnızca PDF, en çok 10 MB.</dd></div>
            </dl>
          </HudCard>
          <HudCard title="Güvenlik">
            <p>Yüklenen görsellerden konum ve cihaz bilgisi silinir. Transkripti yalnızca sahibi ve değerlendiren organizatör açabilir. Dosyalar web sunucusunun dışında saklanır ve her istekte yetki denetlenir.</p>
          </HudCard>
          <p className="field__help">Verilerinin silinmesini istersen organizasyon ekibine yaz. <Link href="/">Ana sayfa</Link></p>
        </div>
      </main>
    </>
  );
}
