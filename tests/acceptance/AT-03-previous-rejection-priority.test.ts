import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { events } from "@/server/db/schema";
import { loadActor } from "@/server/services/auth";
import { updateEventSettings } from "@/server/services/event-settings";
import { listCandidates, saveReview } from "@/server/services/review";
import { freshDb, insertApplication, makeUser } from "../helpers";

describe("AT-03 Önceki yıl reddedilen aday tanınır ve önceliklendirilir", () => {
  let db: Db; let ev27: string; let ev25: string; let org: Actor;
  const ids: Record<string, string> = {};
  const scores = { "Motivasyon": 7, "Deneyim ve portfolyo": 7, "Akademik durum": 7 }; // 70 puan

  beforeAll(async () => {
    db = await freshDb();
    const evs = await db.select().from(events);
    ev27 = evs.find((e) => e.slug === "dino-jam-2027")!.id;
    ev25 = evs.find((e) => e.slug === "dino-jam-2025")!.id;
    org = await loadActor(db, (await makeUser(db, "org@balikesir.edu.tr", [{ role: "organizer", eventId: ev27 }])).id);
    // 2025'te reddedilen, kabul edilen ve hiç başvurmamış üç öğrenci; 2027'de dördüncüsü 2. sınıf.
    await insertApplication(db, ev25, { studentNo: "201911111", status: "rejected", classYear: 3 });
    await insertApplication(db, ev25, { studentNo: "201922222", status: "accepted", classYear: 3 });
    ids.rejectedBefore = (await insertApplication(db, ev27, { studentNo: " 201911111 ", fullName: "Önceki Ret", email: "baska@ogr.balikesir.edu.tr", classYear: 4 })).id;
    ids.acceptedBefore = (await insertApplication(db, ev27, { studentNo: "201922222", fullName: "Önceki Kabul", classYear: 4 })).id;
    ids.fresh = (await insertApplication(db, ev27, { studentNo: "202233333", fullName: "Yeni Aday", classYear: 4 })).id;
    ids.second = (await insertApplication(db, ev27, { studentNo: "202344444", fullName: "İkinci Sınıf", classYear: 2 })).id;
    for (const id of Object.values(ids)) await saveReview(db, org, id, { scores });
    // Bu test yalnızca ödevdeki öncelik bonuslarını ölçer; AGNO ve GitHub katkısı kapalı.
    await updateEventSettings(db, org, ev27, "selection", { priorityClassYears: [2, 3], classYearBonus: 10, previousRejectBonus: 5, waitlistSize: 10, confirmationDays: 3, gpaBonus: 0, githubBonus: 0 });
  });

  const row = async (id: string) => (await listCandidates(db, org, ev27)).find((c) => c.id === id)!;

  it("önceki yıl reddedilen aday işaretlenir ve bonus alır (öğrenci no boşluklarla yazılsa da)", async () => {
    const r = await row(ids.rejectedBefore!);
    expect(r.previousRejection).toBe(true);
    expect(r.bonus).toBe(5);
    expect(r.total).toBe(75);
  });

  it("önceki yıl kabul edilen ya da ilk kez başvuran bonus almaz", async () => {
    expect((await row(ids.acceptedBefore!)).bonus).toBe(0);
    expect((await row(ids.fresh!)).previousRejection).toBe(false);
  });

  it("2.–3. sınıf önceliği ayrı bonus olarak eklenir; eşit puanlı adayların önüne geçer", async () => {
    expect((await row(ids.second!)).bonus).toBe(10);
    const order = (await listCandidates(db, org, ev27)).map((c) => c.fullName);
    expect(order.indexOf("İkinci Sınıf")).toBeLessThan(order.indexOf("Önceki Ret"));
    expect(order.indexOf("Önceki Ret")).toBeLessThan(order.indexOf("Yeni Aday"));
  });

  it("bonuslar yapılandırma merkezinden gelir (kodda sabit değil)", async () => {
    await updateEventSettings(db, org, ev27, "selection", { priorityClassYears: [2, 3], classYearBonus: 10, previousRejectBonus: 20, waitlistSize: 10, confirmationDays: 3, gpaBonus: 0, githubBonus: 0 });
    expect((await row(ids.rejectedBefore!)).total).toBe(90);
    const order = (await listCandidates(db, org, ev27)).map((c) => c.fullName);
    expect(order[0]).toBe("Önceki Ret");
  });

  it("öncelik filtresi yalnızca bonuslu adayları döner", async () => {
    const list = await listCandidates(db, org, ev27, { priorityOnly: true });
    expect(list.map((c) => c.fullName).sort()).toEqual(["Önceki Ret", "İkinci Sınıf"].sort());
    expect(eq).toBeTruthy();
  });
});
