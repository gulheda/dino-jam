import { Dino } from "@/components/ui/Dino";

export default function Loading() {
  return (
    <div className="page-loading" style={{ minHeight: "60vh", display: "grid", placeItems: "center" }} role="status">
      <Dino pose="run" size={56} label="Yükleniyor" />
    </div>
  );
}
