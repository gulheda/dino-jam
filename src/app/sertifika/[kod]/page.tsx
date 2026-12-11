import type { Metadata } from "next";
import QRCode from "qrcode";
import { VerifyCard } from "@/components/certificates/VerifyCard";
import { VerifyForm } from "@/components/certificates/VerifyForm";
import { TopBar } from "@/components/TopBar";
import { HudCard } from "@/components/ui/HudCard";
import { safeDecode, verifyPath } from "@/lib/certificates";
import { getDb } from "@/server/db/client";
import { requestOrigin } from "@/server/request-origin";
import { verifyCertificate } from "@/server/services/certificates";

export const metadata: Metadata = { title: "Sertifika doğrulama sonucu", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** SCR-18a sonuç: belgedeki QR bu adresi açar. İptal edilmiş belge GEÇERSİZ görünür (FR-16.2, AT-22). */
export default async function VerifyResultPage({ params }: { params: Promise<{ kod: string }> }) {
  const { kod } = await params;
  const result = await verifyCertificate(await getDb(), safeDecode(kod).slice(0, 60));
  const origin = await requestOrigin();
  const qrSvg = result.status === "valid"
    ? await QRCode.toString(`${origin}${verifyPath(result.code)}`, { type: "svg", margin: 1, errorCorrectionLevel: "M" })
    : undefined;
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner apply__inner--wide">
          <p className="eyebrow">Vitrin · Sertifika doğrulama</p>
          <h1 className="auth__title">{result.status === "valid" ? "BELGE GEÇERLİ" : result.status === "revoked" ? "BELGE GEÇERSİZ" : "BELGE YOK"}</h1>
          <VerifyCard result={result} origin={origin} qrSvg={qrSvg} />
          <HudCard title="Başka bir belge sorgula">
            <VerifyForm initial={result.status === "not_found" ? (result.code ?? "") : ""} />
          </HudCard>
        </div>
      </main>
    </>
  );
}
