import { count, inArray } from "drizzle-orm";
import type { Db } from "./client";
import { budgetEntries, cateringPlans, events, inventoryItems, sponsors, users } from "./schema";

/** Bütçe demosu (FEAT-21): sentetik sponsor, gelir/gider, envanter ve ikram. Sponsor varsa bir şey eklemez; üretimde çağrılmaz. */
export async function seedBudgetDemo(db: Db) {
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(sponsors);
  if (n > 0) return false;
  const evs = await db.select({ id: events.id, slug: events.slug, jamStartsAt: events.jamStartsAt }).from(events).where(inArray(events.slug, ["dino-jam-2027", "dino-jam-2025"]));
  const staff = await db.select({ id: users.id, email: users.email }).from(users).where(inArray(users.email, ["organizator@demo.dinojam.test", "egitmen@demo.dinojam.test"]));
  const org = staff.find((s) => s.email.startsWith("organizator"))?.id ?? null;
  const ins = staff.find((s) => s.email.startsWith("egitmen"))?.id ?? null;
  const tl = (n: number) => Math.round(n * 100);
  let added = false;

  const cur = evs.find((e) => e.slug === "dino-jam-2027");
  if (cur) {
    // Jam başlangıç gününün İstanbul saatiyle tam saatleri (UTC+3).
    const start = cur.jamStartsAt ?? new Date();
    const day0 = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
    const at = (d: number, h = 12) => new Date(day0 + d * 86400_000 + (h - 3) * 3600_000);
    const [teknokent, piksel, kafe] = await db.insert(sponsors).values([
      { eventId: cur.id, name: "Balıkesir Teknokent", tier: "main", websiteUrl: "https://teknokent.example", cashKurus: tl(25000), inKind: "Jam salonu ve internet", position: 0 },
      { eventId: cur.id, name: "Piksel Yazılım A.Ş.", tier: "gold", websiteUrl: "https://piksel.example", cashKurus: tl(15000), inKind: "4 VR gözlük (ödül)", position: 1 },
      { eventId: cur.id, name: "Kampüs Kafe", tier: "supporter", cashKurus: 0, inKind: "Gece ara ikramı", position: 2 },
    ]).returning({ id: sponsors.id });
    await db.insert(budgetEntries).values([
      { eventId: cur.id, kind: "income", category: "university", title: "Rektörlük etkinlik desteği", amountKurus: tl(10000), occurredOn: at(-60), createdBy: org },
      { eventId: cur.id, kind: "expense", category: "print", title: "Afiş ve rozet baskısı", amountKurus: tl(3200), occurredOn: at(-30), createdBy: org },
      { eventId: cur.id, kind: "expense", category: "prize", title: "Birincilik kupası ve madalyalar", amountKurus: tl(4500), occurredOn: at(-10), createdBy: org },
      { eventId: cur.id, kind: "expense", category: "software", title: "Oyun sunucusu (1 ay)", amountKurus: tl(900), occurredOn: at(-5), createdBy: org },
    ]);
    await db.insert(inventoryItems).values([
      { eventId: cur.id, name: "Uzatma kablosu", category: "equipment", quantity: 20, unitCostKurus: tl(180), responsibleId: org, location: "Teknokent B salonu", status: "ready" },
      { eventId: cur.id, name: "Masa", category: "equipment", quantity: 14, unitCostKurus: null, responsibleId: org, location: "Teknokent B salonu", status: "ready" },
      { eventId: cur.id, name: "VR gözlük", category: "prize", quantity: 4, unitCostKurus: tl(9000), sponsorId: piksel!.id, responsibleId: org, location: "Ödül dolabı", status: "planned" },
      { eventId: cur.id, name: "Katılımcı tişörtü", category: "prize", quantity: 40, unitCostKurus: tl(220), responsibleId: ins, location: "Karşılama masası", status: "planned" },
      { eventId: cur.id, name: "Yaka kartı", category: "stationery", quantity: 60, unitCostKurus: tl(15), responsibleId: ins, location: "Karşılama masası", status: "distributed" },
    ]);
    await db.insert(cateringPlans).values([
      { eventId: cur.id, servedAt: at(0, 9), meal: "breakfast", headcount: 45, unitCostKurus: tl(90), supplier: "Üniversite yemekhanesi" },
      { eventId: cur.id, servedAt: at(0, 13), meal: "lunch", headcount: 45, unitCostKurus: tl(140), supplier: "Üniversite yemekhanesi" },
      { eventId: cur.id, servedAt: at(0, 23), meal: "snack", headcount: 45, unitCostKurus: tl(40), supplier: "Kampüs Kafe", sponsorId: kafe!.id },
      { eventId: cur.id, servedAt: at(1, 13), meal: "lunch", headcount: 45, unitCostKurus: tl(140), supplier: "Üniversite yemekhanesi", sponsorId: null },
    ]);
    void teknokent;
    added = true;
  }

  const old = evs.find((e) => e.slug === "dino-jam-2025");
  if (old) {
    const on = old.jamStartsAt ?? new Date();
    await db.insert(sponsors).values({ eventId: old.id, name: "Balıkesir Teknokent", tier: "main", cashKurus: tl(12000), inKind: "Jam salonu" });
    await db.insert(budgetEntries).values([
      { eventId: old.id, kind: "expense", category: "catering", title: "48 saat ikram", amountKurus: tl(7800), occurredOn: on },
      { eventId: old.id, kind: "expense", category: "prize", title: "Ödüller", amountKurus: tl(3000), occurredOn: on },
    ]);
    added = true;
  }
  return added;
}

