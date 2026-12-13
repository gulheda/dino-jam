import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { announcements, attendance, trainingSessions } from "@/server/db/schema";
import { ForbiddenError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import { playerDashboard } from "@/server/services/player";
import { freshDb, makeUser } from "../helpers";
import { DURING, juryFixture } from "../jury-fixture";

/** Tema açıklanmadan önce (yaratıcı girdi sandığı açık): seed'deki tema zamanı gerçek zamana göre +45 gün. */
const EARLY = new Date();

describe("oyuncu paneli (SCR-07)", () => {
  let db: Db; let f: Awaited<ReturnType<typeof juryFixture>>; let loner: Actor;

  beforeAll(async () => {
    db = await freshDb();
    f = await juryFixture(db, "pl", { teamCount: 3, juryCount: 1, finalize: 2 });
    loner = await loadActor(db, (await makeUser(db, "pl-yalniz@ogr.balikesir.edu.tr", [{ role: "participant", eventId: f.ev }])).id);
    await db.insert(announcements).values([
      { eventId: f.ev, title: "Katılımcılara: yer değişti", body: "B blok", publishedAt: new Date("2027-03-20T08:00:00Z"), audience: ["participant"], isPublic: false },
      { eventId: f.ev, title: "Jüriye özel", body: "x", publishedAt: new Date("2027-03-20T09:00:00Z"), audience: ["jury"], isPublic: false },
    ]);
  });

  it("yalnızca etkinliğin katılımcısı okuyabilir", async () => {
    await expect(playerDashboard(db, f.jury[0]!, f.ev, DURING)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(playerDashboard(db, f.org, f.ev, DURING)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("boş oyuncu: takımı yok, sandık açık → sıradaki görev girdiler; sonra jam rolü", async () => {
    const d = await playerDashboard(db, loner, f.ev, EARLY);
    expect(d.team).toBeNull();
    expect(d.progress.application).toEqual({ step: 4, max: 4 });
    expect(d.progress.submission.step).toBe(0);
    expect(d.progress.inputs?.open).toBe(true);
    expect(d.nextTask.href).toBe("/girdiler");
    expect(d.achievements.find((a) => a.id === "kabul")!.unlocked).toBe(true);
    expect(d.achievements.find((a) => a.id === "takim")!.unlocked).toBe(false);
    // Sandık kapandıktan sonra (jam sırasında) rolü seçilmemiş oyuncunun görevi jam rolü
    expect((await playerDashboard(db, loner, f.ev, DURING)).nextTask.href).toBe("#jam-rolu");
  });

  it("jam sürerken kesinleştirmeyen takım: görev teslim; kesinleştiren: teslim başarımı", async () => {
    const late = await playerDashboard(db, f.teams[2]!.member, f.ev, DURING);
    expect(late.jamPhase).toBe("running");
    expect(late.progress.submission.step).toBe(1);
    expect(late.nextTask.href).toBe("/takim/oyun");
    const done = await playerDashboard(db, f.teams[0]!.member, f.ev, DURING);
    expect(done.progress.submission.step).toBe(2);
    expect(done.team?.size).toBe(3);
    expect(done.achievements.filter((a) => a.unlocked).map((a) => a.id)).toEqual(expect.arrayContaining(["kabul", "takim", "teslim"]));
    expect(done.nextTask.href).toBe("/bildirimler");
  });

  it("süren oturum her şeyden önce gelir; yoklama başarımı ve devam çubuğu", async () => {
    const p = f.teams[0]!.member;
    const [past] = await db.insert(trainingSessions).values([
      { eventId: f.ev, title: "Godot giriş", startsAt: new Date("2027-03-19T09:00:00Z"), endsAt: new Date("2027-03-19T11:00:00Z") },
      { eventId: f.ev, title: "Piksel sanat", startsAt: new Date("2027-03-21T09:00:00Z"), endsAt: new Date("2027-03-21T12:00:00Z") },
    ]).returning();
    await db.insert(attendance).values({ sessionId: past!.id, userId: p.userId, status: "present", method: "qr" });
    const d = await playerDashboard(db, p, f.ev, DURING);
    expect(d.nextTask.title).toBe("Şimdi: Piksel sanat");
    expect(d.progress.attendance.rate).toBe(100);
    expect(d.achievements.find((a) => a.id === "yoklama")!.unlocked).toBe(true);
  });

  it("duyurular: yalnızca bu etkinlik ve hedef kitlesi katılımcı olanlar", async () => {
    const d = await playerDashboard(db, f.teams[0]!.member, f.ev, DURING);
    const titles = d.news.map((n) => n.title);
    expect(titles).toContain("Katılımcılara: yer değişti");
    expect(titles).not.toContain("Jüriye özel");
    expect(d.news.every((n) => n.unread)).toBe(true);
  });
});
