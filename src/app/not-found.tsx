import { Dino } from "@/components/ui/Dino";
import { PixelButton } from "@/components/ui/PixelButton";

export default function NotFound() {
  return (
    <main id="icerik" className="container" style={{ minHeight: "80vh", display: "grid", placeItems: "center", textAlign: "center" }}>
      <div>
        <Dino pose="look" size={112} label="Etrafa bakan Dino" />
        <h1 className="section-title">404 · Bu bölüm haritada yok</h1>
        <p style={{ color: "var(--color-text-muted)" }}>Aradığın sayfa taşınmış ya da henüz açılmamış olabilir.</p>
        <PixelButton href="/">Ana sayfaya dön</PixelButton>
      </div>
    </main>
  );
}
