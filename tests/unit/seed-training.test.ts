import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { events, users } from "@/server/db/schema";
import { seedDemoUsers } from "@/server/db/seed-demo";
import { TRAINING_STAGES, seedTrainingDemo } from "@/server/db/seed-training";
import { stageState } from "@/lib/format";
import { attendanceReport, myAttendance } from "@/server/services/attendance";
import { loadActor } from "@/server/services/auth";
import { getLandingData } from "@/server/services/events";
import { listPayouts } from "@/server/services/payouts";
import { listSchedule } from "@/server/services/training";
import { freshDb } from "../helpers";

/** Ödev 27: "eğitim veya yarışma aşamasında" örnek etkinlik (DINO JAM 2026). */
describe("2026 eğitim kampı demo verisi", () => {
  it("yayında, eğitim aşamasında; oturum, yoklama ve hakediş verisi gerçek servislerden okunur; bir kez çalışır", async () => {
    const db = await freshDb();
    await seedDemoUsers(db);
    expect(await seedTrainingDemo(db)).toBe(true);
    expect(await seedTrainingDemo(db)).toBe(false);

    const now = new Date("2027-01-15T12:00:00+03:00");
    const [ev] = await db.select().from(events).where(eq(events.slug, "dino-jam-2026"));
    expect(ev!.status).toBe("published");
    const training = TRAINING_STAGES.find((s) => s[0] === "2-1")!;
    expect(stageState(new Date(`${training[2]}:00+03:00`), new Date(`${training[3]}:00+03:00`), now)).toBe("active");
    // Vitrin ve başvuru en yeni etkinlikte kalır
    expect((await getLandingData(db, now)).event?.slug).toBe("dino-jam-2027");

    const id = async (email: string) => loadActor(db, (await db.select({ id: users.id }).from(users).where(eq(users.email, email)))[0]!.id);
    const participant = await id("katilimci@demo.dinojam.test");
    const org = await id("organizator@demo.dinojam.test");

    const schedule = await listSchedule(db, participant, ev!.id, now);
    expect(schedule).toHaveLength(8);
    expect(schedule.filter((s) => s.state === "done")).toHaveLength(4); // 9 Ocak oturumu da bitti
    const mine = await myAttendance(db, participant, ev!.id, now);
    expect(mine.threshold).toBe(70);

    const report = await attendanceReport(db, org, ev!.id, now);
    expect(report.rows).toHaveLength(13);
    expect(report.rows.some((r) => r.warn)).toBe(true); // devam koşulunu karşılamayan var

    const pay = await listPayouts(db, org, ev!.id, now);
    expect(new Set(pay.lines.map((l) => l.status))).toEqual(new Set(["paid", "approved", "pending"]));
    expect(pay.summary.paidKurus).toBeGreaterThan(0);
  });
});
