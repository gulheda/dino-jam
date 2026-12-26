import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { events, trainingSessions } from "@/server/db/schema";
import { PROGRAM_SESSIONS, PROGRAM_STAGES, seedProgramDemo } from "@/server/db/seed-program";
import { getEventSettings } from "@/server/services/event-settings";
import { getLandingData } from "@/server/services/events";
import { freshDb } from "../helpers";

/** Demo programı (Teknokent kamp + GameJam yapısı): bir kez uygulanır, vitrinde görünür. */
describe("2027 demo programı", () => {
  it("kontenjan, takım kuralı, aşamalar, oturumlar ve eğitmenler; ikinci çalıştırmada bir şey yapmaz", async () => {
    const db = await freshDb();
    expect(await seedProgramDemo(db)).toBe(true);
    expect(await seedProgramDemo(db)).toBe(false);

    const [ev] = await db.select().from(events).where(eq(events.slug, "dino-jam-2027"));
    expect(ev).toMatchObject({ quota: 24, programmerQuota: 16, designerQuota: 8 });
    expect((await getEventSettings(db, ev!.id)).teams).toEqual({ minSize: 3, maxSize: 3, minDesigners: 1 });
    expect(await db.select().from(trainingSessions).where(eq(trainingSessions.eventId, ev!.id))).toHaveLength(PROGRAM_SESSIONS.length);

    const landing = await getLandingData(db, new Date("2027-01-15T12:00:00+03:00"));
    expect(landing.stages.map((s) => s.title)).toEqual(PROGRAM_STAGES.map((s) => s[1]));
    expect(landing.program[0]).toMatchObject({ title: "Temel Unity Eğitimi — 1. Gün", instructors: ["Nevfel Emre Çiçek"] });
    expect(landing.program.find((p) => p.title === "İleri Unity Eğitimi")?.instructors.sort()).toEqual(["Elbruz Nart Şuruh", "Mehmet Emircan Dede"]);
    expect(landing.staff.map((s) => s.fullName)).toContain("Birkan Beyaz");
    // Başvuru hâlâ açık ve sıradaki tarih başvuru kapanışı
    expect(landing.nextMilestone?.label).toBe("Başvurular kapanıyor");
  });
});
