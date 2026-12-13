import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { COLS, PLACES, ROWS, START, doorAt, findPath, placeCards, step, walkable } from "@/lib/campus-map";
import { events } from "@/server/db/schema";
import { getMapData } from "@/server/services/campus-map";
import { freshDb } from "../helpers";

describe("piksel kampüs haritası modeli (SCR-02)", () => {
  it("her kapı yürünebilir ve başlangıçtan ulaşılabilir; binalar engel", () => {
    expect(walkable(START)).toBe(true);
    for (const p of PLACES) {
      expect(walkable(p.door)).toBe(true);
      expect(walkable({ x: p.rect.x, y: p.rect.y })).toBe(false);
      const path = findPath(START, p.door);
      expect(path.at(-1)).toEqual(p.door);
      // Yol kesintisiz: her adım bir karo, hepsi yürünebilir
      let cur = START;
      for (const t of path) {
        expect(Math.abs(t.x - cur.x) + Math.abs(t.y - cur.y)).toBe(1);
        expect(walkable(t)).toBe(true);
        cur = t;
      }
    }
  });

  it("binaya tıklamak kapısına götürür; harita dışı ve aynı karo boş yol", () => {
    const kule = PLACES.find((p) => p.id === "kule")!;
    expect(findPath(START, { x: kule.rect.x + 1, y: kule.rect.y + 1 }).at(-1)).toEqual(kule.door);
    expect(findPath(START, { x: COLS, y: 0 })).toEqual([]);
    expect(findPath(START, START)).toEqual([]);
    expect(doorAt(kule.door)?.id).toBe("kule");
  });

  it("adım engele ya da kenara çıkmaz", () => {
    expect(step({ x: 0, y: ROWS - 1 }, "left")).toEqual({ x: 0, y: ROWS - 1 });
    expect(step({ x: 0, y: 0 }, "up")).toEqual({ x: 0, y: 0 });
    const kule = PLACES.find((p) => p.id === "kule")!;
    expect(step(kule.door, "up")).toEqual(kule.door); // kapının üstü bina
    expect(step(START, "right")).toEqual({ x: START.x + 1, y: START.y });
  });

  it("harita verisi: yarışma teması ve kişisel veri sızmaz; sonuçlar zamanında", async () => {
    const db = await freshDb();
    const d = await getMapData(db);
    expect(d.event?.slug).toBe("dino-jam-2027");
    expect(d.archived.map((a) => a.slug)).toEqual(["dino-jam-2025"]);
    expect(d.latestNews?.title).toBeTruthy();
    expect(d.results).toBeNull();
    expect(JSON.stringify(d)).not.toContain("Gizli tema");
    await db.update(events).set({ resultsRevealAt: new Date(Date.now() - 1000) }).where(eq(events.slug, "dino-jam-2027"));
    expect((await getMapData(db)).results).toEqual({ slug: "dino-jam-2027" });
    const cards = placeCards(await getMapData(db));
    expect(cards.map((c) => c.id)).toEqual(["kule", "baun", "teknokent", "park", "arsiv"]);
    expect(cards.find((c) => c.id === "teknokent")!.links.map((l) => l.href)).toContain("/sonuclar/dino-jam-2027");
    const park = cards.find((c) => c.id === "park")!;
    expect(park.locked).toBeUndefined();
    expect(park.links.map((l) => l.href)).toEqual(["/medya", "/medya/canli"]);
  });

  it("yayında etkinlik yoksa harita yine çalışır", async () => {
    const db = await freshDb();
    await db.update(events).set({ status: "draft" }).where(eq(events.slug, "dino-jam-2027"));
    const d = await getMapData(db);
    expect(d.event).toBeNull();
    expect(placeCards(d)[0]!.info).toBe("Yeni etkinlik yakında duyurulacak.");
  });
});
