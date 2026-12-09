import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { CheckIn } from "@/components/attendance/CheckIn";
import { Dino } from "@/components/ui/Dino";
import { requireUser } from "@/server/auth/current";

export const metadata: Metadata = { title: "Yoklama", referrer: "no-referrer", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** SCR-09 okut: QR bağlantısı buraya açılır. Giriş yoksa girişten sonra geri döner. */
export default async function CheckInPage({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const { k } = await searchParams;
  await requireUser(k ? `/yoklama?k=${encodeURIComponent(k)}` : "/panel");
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner">
          <p className="eyebrow">SCR-09 · Yoklama</p>
          <h1 className="auth__title">YOKLAMA</h1>
          {k ? <CheckIn code={k} /> : (
            <div className="checkin">
              <Dino pose="look" size={168} label="Etrafa bakan Dino" />
              <p>Yoklama vermek için eğitmeninin ekrandaki QR kodunu telefonunun kamerasıyla okut.</p>
              <Link className="pixel-btn pixel-btn--secondary" href="/panel">Panele dön</Link>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
