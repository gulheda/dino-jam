import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { applications, auditLogs, events } from "@/server/db/schema";
import { ForbiddenError, ValidationError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import { updateEventInfo } from "@/server/services/event-admin";
import { updateEventSettings } from "@/server/services/event-settings";
import { buildShortlist, getCandidate, listCandidates, saveReview, shortlistCsv } from "@/server/services/review";
import { freshDb, insertApplication, makeUser } from "../helpers";

const S = (m: number, d: number, a: number) => ({ scores: { "Motivasyon": m, "Deneyim ve portfolyo": d, "Akademik durum": a } });

describe("aday değerlendirme (FR-04)", () => {
  let db: Db; let ev27: typeof events.$inferSelect; let ev26: string;
  let orgA: Actor; let orgB: Actor; let jury: Actor; let other: Actor;

  beforeAll(async () => {
    db = await freshDb();
    const evs = await db.select().from(events);
    ev27 = evs.find((e) => e.slug === "dino-jam-2027")!;
    ev26 = evs.find((e) => e.slug === "dino-jam-2026")!.id;
    const id = ev27.id;
    orgA = await loadActor(db, (await makeUser(db, "a@balikesir.edu.tr", [{ role: "organizer", eventId: id }])).id);
    orgB = await loadActor(db, (await makeUser(db, "b@balikesir.edu.tr", [{ role: "organizer", eventId: id }])).id);
    jury = await loadActor(db, (await makeUser(db, "j@balikesir.edu.tr", [{ role: "jury", eventId: id }])).id);
    other = await loadActor(db, (await makeUser(db, "o@balikesir.edu.tr", [{ role: "organizer", eventId: ev26 }])).id);
  });

  it("ağırlıklı puan, iki değerlendiricinin ortalaması; ilk puanla durum 'under_review'", async () => {
    const app = await insertApplication(db, ev27.id, { fullName: "Ayşe" });
    await saveReview(db, orgA, app.id, S(10, 10, 10)); // 100
    expect((await db.select().from(applications).where(eq(applications.id, app.id)))[0]!.status).toBe("under_review");
    await saveReview(db, orgB, app.id, S(5, 5, 5)); // 50
    const c = await getCandidate(db, orgA, app.id);
    expect(c.score).toBe(75);
    expect(c.reviewCount).toBe(2);
    expect(c.myReview?.scores).toEqual(S(10, 10, 10).scores);
    expect(c).not.toHaveProperty("reviews"); // diğerlerinin tek tek puanı yok (bağımsızlık)
    await saveReview(db, orgB, app.id, { ...S(7, 7, 7), note: "güncel" }); // upsert
    expect((await getCandidate(db, orgB, app.id)).reviewCount).toBe(2);
  });

  it("geçersiz puan ve eksik kriter 422; jüri ve başka etkinlik organizatörü 403", async () => {
    const app = await insertApplication(db, ev27.id);
    await expect(saveReview(db, orgA, app.id, S(11, 5, 5))).rejects.toBeInstanceOf(ValidationError);
    await expect(saveReview(db, orgA, app.id, { scores: { "Motivasyon": 5 } })).rejects.toBeInstanceOf(ValidationError);
    await expect(saveReview(db, jury, app.id, S(5, 5, 5))).rejects.toBeInstanceOf(ForbiddenError);
    await expect(saveReview(db, other, app.id, S(5, 5, 5))).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listCandidates(db, other, ev27.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getCandidate(db, jury, app.id)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("kriterler ayardan gelir: değişince yeni kriter seti istenir", async () => {
    await updateEventSettings(db, orgA, ev27.id, "review", { criteria: [{ name: "Tutku", weight: 100 }] });
    const app = await insertApplication(db, ev27.id);
    await expect(saveReview(db, orgA, app.id, S(5, 5, 5))).rejects.toBeInstanceOf(ValidationError);
    await saveReview(db, orgA, app.id, { scores: { "Tutku": 9 } });
    expect((await getCandidate(db, orgA, app.id)).score).toBe(90);
    await updateEventSettings(db, orgA, ev27.id, "review", { criteria: [{ name: "Motivasyon", weight: 40 }, { name: "Deneyim ve portfolyo", weight: 30 }, { name: "Akademik durum", weight: 30 }] });
  });

  it("filtre ve sıralama", async () => {
    await insertApplication(db, ev27.id, { faculty: "Fen-Edebiyat Fakültesi", fullName: "Fen Adayı", classYear: 1 });
    const fen = await listCandidates(db, orgA, ev27.id, { faculty: "Fen-Edebiyat Fakültesi" });
    expect(fen.map((c) => c.fullName)).toEqual(["Fen Adayı"]);
    const byDate = await listCandidates(db, orgA, ev27.id, { sort: "date" });
    expect(byDate.at(-1)!.fullName).toBe("Fen Adayı");
    const firstYear = await listCandidates(db, orgA, ev27.id, { classYear: 1 });
    expect(firstYear).toHaveLength(1);
  });

  describe("asil/yedek ve CSV", () => {
    let id: string;
    beforeAll(async () => {
      const [ev] = await db.insert(events).values({ slug: "liste-testi", name: "Liste Testi", year: 2027, status: "published", quota: 2 }).returning();
      id = ev!.id;
      orgA = await loadActor(db, (await makeUser(db, "liste@balikesir.edu.tr", [{ role: "organizer", eventId: id }])).id);
      await updateEventSettings(db, orgA, id, "selection", { priorityClassYears: [], classYearBonus: 0, previousRejectBonus: 0, waitlistSize: 1, confirmationDays: 3 });
      const mk = async (name: string, s: number, o = {}) => { const a = await insertApplication(db, id, { fullName: name, ...o }); await saveReview(db, orgA, a.id, S(s, s, s)); return a; };
      await mk("Üçüncü", 6); await mk("Birinci", 9); await mk("=HYPERLINK(\"http://x\")", 8); await mk("Dördüncü", 5);
      await insertApplication(db, id, { fullName: "Puansız" });
    });

    it("ilk 'kontenjan' asil, sonraki 'yedek' kadarı yedek; puansız aday listede yok", async () => {
      const l = await buildShortlist(db, orgA, id);
      expect(l.primary.map((c) => c.fullName)).toEqual(["Birinci", "=HYPERLINK(\"http://x\")"]);
      expect(l.waitlist.map((c) => c.fullName)).toEqual(["Üçüncü"]);
      expect(l.unreviewed).toBe(1);
    });

    it("kontenjan etkinlikten okunur", async () => {
      await updateEventInfo(db, orgA, id, { name: "Liste Testi", slug: "liste-testi", year: 2027, quota: 3, tagline: null,
        applicationOpensAt: null, applicationClosesAt: null, jamStartsAt: null, jamEndsAt: null, themeRevealAt: null });
      expect((await buildShortlist(db, orgA, id)).primary).toHaveLength(3);
    });

    it("CSV: BOM, ; ayraç, formül enjeksiyonu etkisiz, dışa aktarma denetime yazılır", async () => {
      const csv = await shortlistCsv(db, orgA, id);
      expect(csv.startsWith("﻿")).toBe(true);
      const lines = csv.slice(1).split("\r\n");
      expect(lines[0]).toBe("Liste;Sıra;Ad soyad;Öğrenci no;E-posta;Kategori;Fakülte;Bölüm;Sınıf;AGNO;Puan;Bonus;Toplam;Önceki ret");
      expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`);
      expect(lines[1]!.startsWith("Asil;1;Birinci;")).toBe(true);
      const logs = await db.select().from(auditLogs).where(eq(auditLogs.action, "application.exported"));
      expect(logs).toHaveLength(1);
    });
  });
});
