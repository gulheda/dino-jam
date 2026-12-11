import { Dino } from "@/components/ui/Dino";

/** Diploma tutan Dino (modül 16): maskot + elinde piksel rulo. Renkler token sınıflarından. */
export function DiplomaDino({ size = 112, pose = "idle", label = "Diploma tutan Dino" }: { size?: 112 | 168; pose?: "idle" | "jump"; label?: string }) {
  return (
    <span className="diploma-dino" role="img" aria-label={label} style={{ ["--dino" as string]: `${size}px` }}>
      <Dino pose={pose} size={size} label="" />
      <svg className="diploma-dino__scroll" viewBox="0 0 12 8" aria-hidden="true" shapeRendering="crispEdges">
        <rect className="diploma-dino__ink" x="0" y="1" width="12" height="6" />
        <rect className="diploma-dino__paper" x="1" y="2" width="10" height="4" />
        <rect className="diploma-dino__ink" x="3" y="3" width="6" height="1" />
        <rect className="diploma-dino__ribbon" x="5" y="5" width="2" height="3" />
      </svg>
    </span>
  );
}
