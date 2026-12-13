import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { applications, auditLogs, events, payouts, trainingSessions, workLogs } from "@/server/db/schema";
import { ConflictError, ForbiddenError, ValidationError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import {
  addCatering, addEntry, addInventory, addSponsor, budgetBoard, budgetTotals, deleteEntry, deleteSponsor, publicSponsors, updateInventory, updateSponsor,
} from "@/server/services/budget";
import { eventReport, reportTables } from "@/server/services/reports";
import { freshDb, makeUser } from "../helpers";

describe("sponsor, bütçe ve envanter (FR-17.1, SCR-28)", () => {
  let db: Db; let ev: string; let archived: string; let org: Actor; let instructor: Actor; let player: Actor; let otherOrg: Actor;
  let gold: string; let support: string;

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    archived = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2025")))[0]!.id;
    org = await loadActor(db, (await makeUser(db, "bt-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }, { role: "organizer", eventId: archived }])).id);
    instructor = await loadActor(db, (await makeUser(db, "bt-egitmen@balikesir.edu.tr", [{ role: "instructor", eventId: ev }])).id);
    player = await loadActor(db, (await makeUser(db, "bt-p@ogr.balikesir.edu.tr", [{ role: "participant", eventId: ev }])).id);
    otherOrg = await loadActor(db, (await makeUser(db, "bt-org2@balikesir.edu.tr", [{ role: "organizer", eventId: archived }])).id);
    // 4 onaylı katılımcı ve 1 eğitmen hakedişi (1.500 TL)
    await db.insert(applications).values([0, 1, 2, 3].map((i) => ({
      eventId: ev, studentNo: `2021000${i}`, fullName: `Sentetik ${i}`, email: `bt${i}@ogr.balikesir.edu.tr`, phone: "+90 555 000 0000",
      faculty: "Mühendislik", department: "Bölüm", classYear: 2, motivation: "m", status: "confirmed" as const,
    })));
    const [s] = await db.insert(trainingSessions).values({ eventId: ev, title: "Unity", startsAt: new Date("2027-02-01T09:00:00Z"), endsAt: new Date("2027-02-01T11:00:00Z") }).returning();
    const [w] = await db.insert(workLogs).values({ sessionId: s!.id, userId: instructor.userId, role: "instructor", plannedMinutes: 120, minutes: 120, status: "approved" }).returning();
    await db.insert(payouts).values({ eventId: ev, userId: instructor.userId, workLogId: w!.id, kind: "regular", minutes: 120, hourlyKurus: 75000, amountKurus: 150000, status: "approved" });
  });

  it("yalnızca etkinliğin organizatörü; arşiv salt okunur", async () => {
    await expect(budgetBoard(db, player, ev)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(budgetBoard(db, instructor, ev)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(addSponsor(db, otherOrg, ev, { name: "X", tier: "gold" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(addSponsor(db, org, archived, { name: "Geç Kalan", tier: "gold" })).rejects.toBeInstanceOf(ConflictError);
    expect((await budgetBoard(db, org, archived)).readOnly).toBe(true);
  });

  it("sponsor: doğrulama, https adres, benzersiz ad; vitrinde tutar yok", async () => {
    await expect(addSponsor(db, org, ev, { name: "A", tier: "gold" })).rejects.toBeInstanceOf(ValidationError);
    await expect(addSponsor(db, org, ev, { name: "Kötü Link", tier: "gold", websiteUrl: "javascript:alert(1)" })).rejects.toBeInstanceOf(ValidationError);
    await expect(addSponsor(db, org, ev, { name: "Eksi", tier: "gold", cash: "-5" })).rejects.toBeInstanceOf(ValidationError);
    gold = (await addSponsor(db, org, ev, { name: "Piksel Yazılım", tier: "gold", websiteUrl: "https://ornek.test", cash: "10.000", inKind: "2 VR gözlük", isPublic: "on" })).id;
    support = (await addSponsor(db, org, ev, { name: "Kampüs Kafe", tier: "supporter", cash: "" , isPublic: "on" })).id;
    const hidden = (await addSponsor(db, org, ev, { name: "Gizli Bağışçı", tier: "main", cash: "5000,50" })).id;
    await expect(addSponsor(db, org, ev, { name: "Piksel Yazılım", tier: "silver" })).rejects.toBeInstanceOf(ValidationError);
    const pub = await publicSponsors(db, ev);
    expect(pub.map((s) => s.name)).toEqual(["Piksel Yazılım", "Kampüs Kafe"]);
    expect(JSON.stringify(pub)).not.toMatch(/cash|1000000|VR/i);
    await updateSponsor(db, org, hidden, { name: "Gizli Bağışçı", tier: "main", cash: "5.000,50", isPublic: "on" });
    expect((await publicSponsors(db, ev))[0]!.name).toBe("Gizli Bağışçı");
    await updateSponsor(db, org, hidden, { name: "Gizli Bağışçı", tier: "main", cash: "5.000,50", isPublic: "" }); // kutucuk boş
    expect((await publicSponsors(db, ev)).map((s) => s.name)).not.toContain("Gizli Bağışçı");
    await deleteSponsor(db, org, hidden);
  });

  it("gelir/gider, envanter ve ikram: sponsorlu ve bağış kalemler gidere yazılmaz", async () => {
    await expect(addEntry(db, org, ev, { kind: "expense", category: "uydurma", title: "x x", amount: "10", occurredOn: "2027-03-01" })).rejects.toBeInstanceOf(ValidationError);
    await expect(addEntry(db, org, ev, { kind: "expense", category: "venue", title: "Salon", amount: "0", occurredOn: "2027-03-01" })).rejects.toBeInstanceOf(ValidationError);
    await addEntry(db, org, ev, { kind: "expense", category: "print", title: "Afiş baskısı", amount: "1.200", occurredOn: "2027-02-10" });
    await addEntry(db, org, ev, { kind: "expense", category: "catering", title: "Su ve meyve", amount: "300", occurredOn: "2027-03-20" });
    const uni = await addEntry(db, org, ev, { kind: "income", category: "university", title: "Rektörlük desteği", amount: "4000", occurredOn: "2027-01-15" });
    const tmp = await addEntry(db, org, ev, { kind: "income", category: "grant", title: "Silinecek", amount: "1", occurredOn: "2027-01-15" });
    await deleteEntry(db, org, tmp.id);
    void uni;

    await expect(addInventory(db, org, ev, { name: "Laptop", category: "equipment", quantity: "2", responsibleId: player.userId })).rejects.toBeInstanceOf(ValidationError);
    await addInventory(db, org, ev, { name: "Uzatma kablosu", category: "equipment", quantity: "10", unitCost: "150", responsibleId: instructor.userId, location: "B blok" });
    await addInventory(db, org, ev, { name: "Sponsor tişörtü", category: "prize", quantity: "40", unitCost: "200", sponsorId: gold });
    const donated = await addInventory(db, org, ev, { name: "Masa", category: "equipment", quantity: "12" });
    await updateInventory(db, org, donated.id, { status: "ready", quantity: "14", responsibleId: "" });

    await expect(addCatering(db, org, ev, { servedAt: "2027-03-20T12:00", meal: "lunch", headcount: "0" })).rejects.toBeInstanceOf(ValidationError);
    await addCatering(db, org, ev, { servedAt: "2027-03-20T12:00", meal: "lunch", headcount: "40", unitCost: "125", supplier: "Yemekhane" });
    await addCatering(db, org, ev, { servedAt: "2027-03-20T16:00", meal: "snack", headcount: "40", unitCost: "30", sponsorId: support });

    const t = await budgetTotals(db, ev);
    // Gelir: sponsor nakit 10.000 + üniversite 4.000
    expect(t.sponsorCashKurus).toBe(1_000_000);
    expect(t.incomeKurus).toBe(1_400_000);
    const byKey = Object.fromEntries(t.costLines.map((l) => [l.key, l.kurus]));
    // İkram: 300 (elle) + 40×125 (plan); sponsorlu ara ikram hariç
    expect(byKey.catering).toBe(30_000 + 500_000);
    expect(byKey.equipment).toBe(150_000); // bağış masa ve sponsorlu tişört hariç
    expect(byKey.print).toBe(120_000);
    expect(byKey.instructors).toBe(150_000);
    expect(byKey.prize).toBeUndefined();
    expect(t.expenseKurus).toBe(950_000);
    expect(t.balanceKurus).toBe(450_000);
    expect(t.perParticipantKurus).toBe(237_500);
    expect(t.inKind.map((k) => k.source)).toEqual(expect.arrayContaining(["Piksel Yazılım", "Kampüs Kafe"]));
    expect(t.costLines[0]!.key).toBe("catering"); // en büyük kalem önce

    const board = await budgetBoard(db, org, ev);
    expect(board.inventory.find((i) => i.name === "Masa")).toMatchObject({ status: "ready", quantity: 14, responsible: null });
    expect(board.staff.map((s) => s.id)).toEqual(expect.arrayContaining([org.userId, instructor.userId]));
    expect(board.staff.map((s) => s.id)).not.toContain(player.userId);
    expect(await db.select().from(auditLogs).where(eq(auditLogs.action, "budget.entry_deleted"))).toHaveLength(1);
    const logged = JSON.stringify(await db.select({ d: auditLogs.data }).from(auditLogs));
    expect(logged).not.toMatch(/Kurus|amount|1000000/);
  });

  it("maliyet raporu rapor sekmesine ve dışa aktarmaya girer", async () => {
    const r = await eventReport(db, org, ev);
    expect(r.budget).toMatchObject({ incomeKurus: 1_400_000, expenseKurus: 950_000, balanceKurus: 450_000, totalKurus: 150_000 });
    const tables = reportTables(r);
    const cost = tables.find((x) => x.title === "Maliyet kalemleri")!;
    expect(cost.rows[0]).toEqual(["İkram", 5300, 56]);
    expect(tables.find((x) => x.title === "Bütçe")!.rows).toEqual(expect.arrayContaining([["Bakiye (TL)", 4500], ["Katılımcı başına maliyet (TL)", 2375]]));
    expect(tables.find((x) => x.title === "Ayni destekler")!.rows.length).toBe(3);
  });
});
