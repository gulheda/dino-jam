"use client";
import { Dino } from "@/components/ui/Dino";
import { PixelButton } from "@/components/ui/PixelButton";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="icerik" className="container" style={{ minHeight: "80vh", display: "grid", placeItems: "center", textAlign: "center" }}>
      <div>
        <Dino pose="scratch" size={112} label="Başını kaşıyan Dino" />
        <h1 className="section-title">Bir şeyler ters gitti</h1>
        <p style={{ color: "var(--color-text-muted)" }}>Sunucu şu an yanıt veremedi. Birazdan tekrar dene.</p>
        <PixelButton onClick={reset}>Tekrar dene</PixelButton>
      </div>
    </main>
  );
}
