import { describe, expect, it } from "vitest";
import { DINO_BODY, DINO_LEGS } from "@/components/ui/Dino";
import { buildWorld, spriteToBoxes } from "@/lib/world3d/build";

describe("3B kampüs dünyası (SCR-01)", () => {
  const w = buildWorld();
  it("aynı tohumla aynı dünya; tüm kutular sonlu ve pozitif boyutlu", () => {
    expect(JSON.stringify(buildWorld())).toBe(JSON.stringify(w));
    const all = [...w.boxes, ...w.flag, ...w.dino.body, ...w.dino.eye, ...Object.values(w.dino.legs).flat()];
    for (const b of all) {
      expect([b.x, b.y, b.z, b.w, b.h, b.d].every(Number.isFinite)).toBe(true);
      expect(b.w > 0 && b.h > 0 && b.d > 0).toBe(true);
    }
  });
  it("Dino sprite'ı piksel piksel voxel'e döner (koşular birleşik)", () => {
    const px = (rows: string[]) => rows.join("").replace(/\./g, "").length;
    const { body, eye } = spriteToBoxes(DINO_BODY, 0, 5);
    expect([...body, ...eye].reduce((n, b) => n + b.w, 0)).toBe(px(DINO_BODY));
    expect(eye.length).toBeGreaterThan(0);
    for (const k of Object.keys(DINO_LEGS) as (keyof typeof DINO_LEGS)[]) expect(w.dino.legs[k].reduce((n, b) => n + b.w, 0)).toBe(px(DINO_LEGS[k]));
    // Ayaklar zemine (y=0) basar
    expect(Math.min(...w.dino.legs.stand.map((b) => b.y))).toBe(0);
  });
  it("sahne kadraja sığar; renkler token adı", () => {
    const ground = w.boxes[0]!;
    // Ufuk silueti (z < -140) kadraj dışında sisin içinde kalır; kampüs sınır içinde.
    for (const b of w.boxes.slice(1).filter((b) => b.z > -140)) expect(Math.abs(b.x + b.w / 2)).toBeLessThanOrEqual(w.halfWidth);
    expect(ground.c).toBe("bg-night");
    for (const b of w.boxes) expect(b.c).toMatch(/^[a-z-]+$/);
  });
});
