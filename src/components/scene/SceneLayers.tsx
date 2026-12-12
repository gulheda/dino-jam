import { HeroDiorama } from "./HeroDiorama";
import { PixelRain, StarField } from "./PixelRain";

/**
 * Afiş sahnesinin 5 parallax katmanı. Piksel sanat `scripts/art/build_scene.py` ile üretilir
 * (720×330 mantıksal piksel; 1440 px ekranda tam 2×).
 */
/** `calm`: temanın "sade" düzeni; yıldız, yağmur ve 3B diorama çizilmez. */
export function SceneLayers({ calm = false }: { calm?: boolean }) {
  return (
    <>
      <div className="layer layer--sky">{!calm && <StarField />}</div>
      {!calm && <div className="layer layer--rain"><PixelRain /></div>}
      <div className="layer layer--back"><img className="scene-img" src="/art/scene-back.png" alt="" width={720} height={330} /></div>
      <div className="layer layer--front"><img className="scene-img" src="/art/scene-front.png" alt="" width={720} height={330} /></div>
      <div className="layer layer--floor"><img className="floor-img" src="/art/scene-floor.png" alt="" width={720} height={72} /></div>
      {!calm && <div className="layer layer--diorama"><HeroDiorama /></div>}
    </>
  );
}
