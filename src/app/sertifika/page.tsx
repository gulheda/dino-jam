import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DiplomaDino } from "@/components/certificates/DiplomaDino";
import { VerifyForm } from "@/components/certificates/VerifyForm";
import { TopBar } from "@/components/TopBar";
import { HudCard } from "@/components/ui/HudCard";
import { normalizeCode, verifyPath } from "@/lib/certificates";

export const metadata: Metadata = { title: "Sertifika doğrula" };

/** SCR-18a: numara ile herkese açık doğrulama (FR-16.1). Formdan gelen numara kanonik adrese yönlenir. */
export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ kod?: string }> }) {
  const { kod } = await searchParams;
  if (kod?.trim()) redirect(verifyPath(normalizeCode(kod) ?? kod.trim().slice(0, 40)));
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner">
          <p className="eyebrow">Vitrin · SCR-18</p>
          <h1 className="auth__title">SERTİFİKA DOĞRULA</h1>
          <HudCard title="Belge numarası" active>
            <div className="cert-intro">
              <DiplomaDino size={112} />
              <p>DINO JAM&apos;in düzenlediği her katılım, başarı ve teşekkür belgesinin altında bir numara ve QR kod bulunur. Numarayı yaz; belgenin geçerli mi, iptal mi edildiğini hemen gör.</p>
            </div>
            <VerifyForm />
          </HudCard>
        </div>
      </main>
    </>
  );
}
