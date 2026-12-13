import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, INVENTORY_TO_EXPENSE } from "@/lib/budget";
import { safeExternalUrl } from "@/lib/game-package";
import { can, type Actor } from "../auth/can";
import type { Db } from "../db/client";
import {
  applications, auditLogs, budgetEntries, cateringPlans, eventRoleAssignments, events, inventoryItems, payouts, sponsors, users,
} from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError, isUniqueViolation } from "../errors";
import { cateringInput, entryInput, inventoryInput, inventoryUpdate, sponsorInput } from "./budget.schema";
import { parse } from "./validation";

/**
 * Sponsor, bütçe ve envanter (FR-17.1, SCR-28). Tutarlar kuruş. Yalnızca organizatör/admin (event.manage);
 * arşivlenmiş etkinlik salt okunur. Vitrine yalnızca sponsor adı, seviyesi ve web adresi çıkar.
 */

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const TIER_ORDER = sql`case ${sponsors.tier} when 'main' then 0 when 'gold' then 1 when 'silver' then 2 else 3 end`;
const STAFF = ["organizer", "instructor", "assistant_instructor"] as const;

async function eventOf(db: Db, actor: Actor, eventId: string, write: boolean) {
  if (!isUuid(eventId)) throw new NotFoundError("Etkinlik bulunamadı.");
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const [e] = await db.select({ id: events.id, name: events.name, status: events.status }).from(events).where(eq(events.id, eventId));
  if (!e) throw new NotFoundError("Etkinlik bulunamadı.");
  if (write && e.status === "archived") throw new ConflictError("Arşivlenmiş etkinliğin bütçesi salt okunur.");
  return e;
}

async function audit(db: Db, actor: Actor, eventId: string, action: string, entity: string, entityId: string, data: Record<string, unknown> = {}) {
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId, action, entity, entityId, data });
}

/** Seçilen sponsor ve sorumlu bu etkinliğe ait olmalı. */
async function checkRefs(db: Db, eventId: string, refs: { sponsorId?: string | null; responsibleId?: string | null }) {
  if (refs.sponsorId) {
    const [s] = await db.select({ id: sponsors.id }).from(sponsors).where(and(eq(sponsors.id, refs.sponsorId), eq(sponsors.eventId, eventId)));
    if (!s) throw new ValidationError("Sponsor bulunamadı.", { sponsorId: ["Listeden bu etkinliğin sponsorlarından birini seç."] });
  }
  if (refs.responsibleId) {
    const [r] = await db.select({ id: eventRoleAssignments.userId }).from(eventRoleAssignments)
      .where(and(eq(eventRoleAssignments.userId, refs.responsibleId), eq(eventRoleAssignments.eventId, eventId), inArray(eventRoleAssignments.role, [...STAFF])));
    if (!r) throw new ValidationError("Sorumlu bulunamadı.", { responsibleId: ["Sorumlu etkinlik ekibinden (organizatör ya da eğitmen) olmalı."] });
  }
}

// ── Maliyet raporu ────────────────────────────────────────

export type CostLine = { key: string; label: string; kurus: number; sources: { manual: number; catering: number; inventory: number; instructors: number } };

/** Yetki denetimi yapmaz: çağıran (rapor ya da sekme) denetler. */
export async function budgetTotals(db: Db, eventId: string) {
  const [sp, entries, inv, cat, pay, [confirmed]] = await Promise.all([
    db.select({ name: sponsors.name, cash: sponsors.cashKurus, inKind: sponsors.inKind }).from(sponsors).where(eq(sponsors.eventId, eventId)),
    db.select({ kind: budgetEntries.kind, category: budgetEntries.category, total: sql<number>`coalesce(sum(${budgetEntries.amountKurus}), 0)::bigint` })
      .from(budgetEntries).where(eq(budgetEntries.eventId, eventId)).groupBy(budgetEntries.kind, budgetEntries.category),
    db.select({ name: inventoryItems.name, category: inventoryItems.category, quantity: inventoryItems.quantity, unit: inventoryItems.unit, unitCost: inventoryItems.unitCostKurus, sponsorName: sponsors.name })
      .from(inventoryItems).leftJoin(sponsors, eq(sponsors.id, inventoryItems.sponsorId)).where(eq(inventoryItems.eventId, eventId)),
    db.select({ headcount: cateringPlans.headcount, unitCost: cateringPlans.unitCostKurus, meal: cateringPlans.meal, sponsorName: sponsors.name })
      .from(cateringPlans).leftJoin(sponsors, eq(sponsors.id, cateringPlans.sponsorId)).where(eq(cateringPlans.eventId, eventId)),
    db.select({ total: sql<number>`coalesce(sum(${payouts.amountKurus}), 0)::bigint` }).from(payouts).where(eq(payouts.eventId, eventId)),
    db.select({ n: sql<number>`count(*)::int` }).from(applications).where(and(eq(applications.eventId, eventId), eq(applications.status, "confirmed"))),
  ]);

  const lines = new Map<string, CostLine>();
  const line = (key: string, label: string) => {
    if (!lines.has(key)) lines.set(key, { key, label, kurus: 0, sources: { manual: 0, catering: 0, inventory: 0, instructors: 0 } });
    return lines.get(key)!;
  };
  for (const e of entries.filter((x) => x.kind === "expense")) {
    const l = line(e.category, EXPENSE_CATEGORIES[e.category as keyof typeof EXPENSE_CATEGORIES] ?? e.category);
    l.kurus += Number(e.total); l.sources.manual += Number(e.total);
  }
  for (const c of cat) {
    if (c.sponsorName) continue;
    const k = c.headcount * c.unitCost;
    const l = line("catering", EXPENSE_CATEGORIES.catering); l.kurus += k; l.sources.catering += k;
  }
  for (const i of inv) {
    if (i.unitCost === null || i.sponsorName) continue;
    const key = INVENTORY_TO_EXPENSE[i.category];
    const k = i.quantity * i.unitCost;
    const l = line(key, EXPENSE_CATEGORIES[key]); l.kurus += k; l.sources.inventory += k;
  }
  const instructorKurus = Number(pay[0]?.total ?? 0);
  if (instructorKurus > 0) { const l = line("instructors", "Eğitmen hakedişi"); l.kurus += instructorKurus; l.sources.instructors += instructorKurus; }

  const sponsorCash = sp.reduce((a, s) => a + s.cash, 0);
  const income = entries.filter((x) => x.kind === "income").map((e) => ({
    key: e.category, label: INCOME_CATEGORIES[e.category as keyof typeof INCOME_CATEGORIES] ?? e.category, kurus: Number(e.total),
  }));
  const incomeKurus = sponsorCash + income.reduce((a, x) => a + x.kurus, 0);
  const costLines = [...lines.values()].filter((l) => l.kurus > 0).sort((a, b) => b.kurus - a.kurus);
  const expenseKurus = costLines.reduce((a, l) => a + l.kurus, 0);
  const participants = confirmed?.n ?? 0;
  const inKind = [
    ...sp.filter((s) => s.inKind).map((s) => ({ source: s.name, what: s.inKind })),
    ...inv.filter((i) => i.sponsorName).map((i) => ({ source: i.sponsorName!, what: `${i.quantity} ${i.unit} ${i.name}` })),
    ...cat.filter((c) => c.sponsorName).map((c) => ({ source: c.sponsorName!, what: `${c.headcount} kişilik ikram` })),
  ];
  return {
    sponsorCashKurus: sponsorCash, income, incomeKurus, costLines, expenseKurus, instructorKurus,
    balanceKurus: incomeKurus - expenseKurus, participants,
    perParticipantKurus: participants > 0 ? Math.round(expenseKurus / participants) : null,
    inKind,
  };
}

export type BudgetTotals = Awaited<ReturnType<typeof budgetTotals>>;

// ── Sekme verisi ──────────────────────────────────────────

export async function budgetBoard(db: Db, actor: Actor, eventId: string) {
  const e = await eventOf(db, actor, eventId, false);
  const [sponsorRows, entryRows, invRows, catRows, staff, totals] = await Promise.all([
    db.select().from(sponsors).where(eq(sponsors.eventId, eventId)).orderBy(TIER_ORDER, asc(sponsors.position), asc(sponsors.name)),
    db.select({ e: budgetEntries, sponsorName: sponsors.name }).from(budgetEntries).leftJoin(sponsors, eq(sponsors.id, budgetEntries.sponsorId))
      .where(eq(budgetEntries.eventId, eventId)).orderBy(desc(budgetEntries.occurredOn), desc(budgetEntries.createdAt)),
    db.select({ i: inventoryItems, sponsorName: sponsors.name, responsible: users.fullName }).from(inventoryItems)
      .leftJoin(sponsors, eq(sponsors.id, inventoryItems.sponsorId)).leftJoin(users, eq(users.id, inventoryItems.responsibleId))
      .where(eq(inventoryItems.eventId, eventId)).orderBy(asc(inventoryItems.category), asc(inventoryItems.name)),
    db.select({ c: cateringPlans, sponsorName: sponsors.name }).from(cateringPlans).leftJoin(sponsors, eq(sponsors.id, cateringPlans.sponsorId))
      .where(eq(cateringPlans.eventId, eventId)).orderBy(asc(cateringPlans.servedAt)),
    db.selectDistinct({ id: users.id, fullName: users.fullName }).from(eventRoleAssignments).innerJoin(users, eq(users.id, eventRoleAssignments.userId))
      .where(and(eq(eventRoleAssignments.eventId, eventId), inArray(eventRoleAssignments.role, [...STAFF]))).orderBy(asc(users.fullName)),
    budgetTotals(db, eventId),
  ]);
  return {
    event: e, readOnly: e.status === "archived", totals,
    sponsors: sponsorRows,
    entries: entryRows.map((r) => ({ ...r.e, sponsorName: r.sponsorName })),
    inventory: invRows.map((r) => ({ ...r.i, sponsorName: r.sponsorName, responsible: r.responsible })),
    catering: catRows.map((r) => ({ ...r.c, sponsorName: r.sponsorName, totalKurus: r.c.headcount * r.c.unitCostKurus })),
    staff,
  };
}

// ── Sponsor ───────────────────────────────────────────────

function sponsorValues(raw: unknown) {
  const v = parse(sponsorInput, raw, "Sponsor bilgisinde düzeltilmesi gereken alanlar var.");
  let websiteUrl: string | null = null;
  if (v.websiteUrl) {
    websiteUrl = safeExternalUrl(v.websiteUrl);
    if (!websiteUrl) throw new ValidationError("Web adresi kabul edilmedi.", { websiteUrl: ["Adres https:// ile başlamalı."] });
  }
  return { name: v.name, tier: v.tier, websiteUrl, cashKurus: v.cash, inKind: v.inKind, isPublic: v.isPublic };
}

export async function addSponsor(db: Db, actor: Actor, eventId: string, raw: unknown) {
  await eventOf(db, actor, eventId, true);
  const values = sponsorValues(raw);
  try {
    const [s] = await db.insert(sponsors).values({ eventId, ...values }).returning({ id: sponsors.id });
    await audit(db, actor, eventId, "budget.sponsor_added", "sponsor", s!.id, { tier: values.tier });
    return s!;
  } catch (err) {
    if (isUniqueViolation(err)) throw new ValidationError("Bu sponsor zaten kayıtlı.", { name: ["Bu adla bir sponsor zaten var."] });
    throw err;
  }
}

async function sponsorOf(db: Db, actor: Actor, id: string) {
  if (!isUuid(id)) throw new NotFoundError("Sponsor bulunamadı.");
  const [s] = await db.select().from(sponsors).where(eq(sponsors.id, id));
  if (!s) throw new NotFoundError("Sponsor bulunamadı.");
  await eventOf(db, actor, s.eventId, true);
  return s;
}

export async function updateSponsor(db: Db, actor: Actor, id: string, raw: unknown) {
  const s = await sponsorOf(db, actor, id);
  const values = sponsorValues(raw);
  try {
    await db.update(sponsors).set(values).where(eq(sponsors.id, s.id));
  } catch (err) {
    if (isUniqueViolation(err)) throw new ValidationError("Bu sponsor zaten kayıtlı.", { name: ["Bu adla bir sponsor zaten var."] });
    throw err;
  }
  await audit(db, actor, s.eventId, "budget.sponsor_updated", "sponsor", s.id);
  return { eventId: s.eventId };
}

export async function deleteSponsor(db: Db, actor: Actor, id: string) {
  const s = await sponsorOf(db, actor, id);
  await db.delete(sponsors).where(eq(sponsors.id, s.id));
  await audit(db, actor, s.eventId, "budget.sponsor_deleted", "sponsor", s.id);
  return { eventId: s.eventId };
}

/** Vitrin: yalnızca görünür sponsorların adı, seviyesi ve adresi. Tutar dönmez. */
export async function publicSponsors(db: Db, eventId: string) {
  return db.select({ id: sponsors.id, name: sponsors.name, tier: sponsors.tier, websiteUrl: sponsors.websiteUrl }).from(sponsors)
    .where(and(eq(sponsors.eventId, eventId), eq(sponsors.isPublic, true))).orderBy(TIER_ORDER, asc(sponsors.position), asc(sponsors.name));
}

// ── Gelir / gider ─────────────────────────────────────────

export async function addEntry(db: Db, actor: Actor, eventId: string, raw: unknown) {
  await eventOf(db, actor, eventId, true);
  const v = parse(entryInput, raw, "Kayıtta düzeltilmesi gereken alanlar var.");
  await checkRefs(db, eventId, { sponsorId: v.sponsorId });
  const [r] = await db.insert(budgetEntries).values({
    eventId, kind: v.kind, category: v.category, title: v.title, amountKurus: v.amount!, occurredOn: v.occurredOn, sponsorId: v.sponsorId, note: v.note, createdBy: actor.userId,
  }).returning({ id: budgetEntries.id });
  await audit(db, actor, eventId, "budget.entry_added", "budget_entry", r!.id, { kind: v.kind, category: v.category });
  return r!;
}

export async function deleteEntry(db: Db, actor: Actor, id: string) {
  if (!isUuid(id)) throw new NotFoundError("Kayıt bulunamadı.");
  const [r] = await db.select({ id: budgetEntries.id, eventId: budgetEntries.eventId }).from(budgetEntries).where(eq(budgetEntries.id, id));
  if (!r) throw new NotFoundError("Kayıt bulunamadı.");
  await eventOf(db, actor, r.eventId, true);
  await db.delete(budgetEntries).where(eq(budgetEntries.id, id));
  await audit(db, actor, r.eventId, "budget.entry_deleted", "budget_entry", id);
  return { eventId: r.eventId };
}

// ── Envanter ──────────────────────────────────────────────

export async function addInventory(db: Db, actor: Actor, eventId: string, raw: unknown) {
  await eventOf(db, actor, eventId, true);
  const v = parse(inventoryInput, raw, "Malzemede düzeltilmesi gereken alanlar var.");
  await checkRefs(db, eventId, v);
  const [r] = await db.insert(inventoryItems).values({
    eventId, name: v.name, category: v.category, quantity: v.quantity, unit: v.unit, unitCostKurus: v.unitCost,
    sponsorId: v.sponsorId, responsibleId: v.responsibleId, location: v.location,
  }).returning({ id: inventoryItems.id });
  await audit(db, actor, eventId, "budget.inventory_added", "inventory_item", r!.id, { category: v.category });
  return r!;
}

async function itemOf(db: Db, actor: Actor, id: string) {
  if (!isUuid(id)) throw new NotFoundError("Malzeme bulunamadı.");
  const [r] = await db.select({ id: inventoryItems.id, eventId: inventoryItems.eventId }).from(inventoryItems).where(eq(inventoryItems.id, id));
  if (!r) throw new NotFoundError("Malzeme bulunamadı.");
  await eventOf(db, actor, r.eventId, true);
  return r;
}

export async function updateInventory(db: Db, actor: Actor, id: string, raw: unknown, now = new Date()) {
  const r = await itemOf(db, actor, id);
  const v = parse(inventoryUpdate, raw, "Malzemede düzeltilmesi gereken alanlar var.");
  await checkRefs(db, r.eventId, v);
  await db.update(inventoryItems).set({ status: v.status, quantity: v.quantity, responsibleId: v.responsibleId, updatedAt: now }).where(eq(inventoryItems.id, id));
  await audit(db, actor, r.eventId, "budget.inventory_updated", "inventory_item", id, { status: v.status });
  return { eventId: r.eventId };
}

export async function deleteInventory(db: Db, actor: Actor, id: string) {
  const r = await itemOf(db, actor, id);
  await db.delete(inventoryItems).where(eq(inventoryItems.id, id));
  await audit(db, actor, r.eventId, "budget.inventory_deleted", "inventory_item", id);
  return { eventId: r.eventId };
}

// ── İkram planı ───────────────────────────────────────────

export async function addCatering(db: Db, actor: Actor, eventId: string, raw: unknown) {
  await eventOf(db, actor, eventId, true);
  const v = parse(cateringInput, raw, "İkram planında düzeltilmesi gereken alanlar var.");
  await checkRefs(db, eventId, { sponsorId: v.sponsorId });
  const [r] = await db.insert(cateringPlans).values({
    eventId, servedAt: v.servedAt, meal: v.meal, headcount: v.headcount, unitCostKurus: v.unitCost, supplier: v.supplier, sponsorId: v.sponsorId, note: v.note,
  }).returning({ id: cateringPlans.id });
  await audit(db, actor, eventId, "budget.catering_added", "catering_plan", r!.id, { meal: v.meal });
  return r!;
}

export async function deleteCatering(db: Db, actor: Actor, id: string) {
  if (!isUuid(id)) throw new NotFoundError("İkram kaydı bulunamadı.");
  const [r] = await db.select({ id: cateringPlans.id, eventId: cateringPlans.eventId }).from(cateringPlans).where(eq(cateringPlans.id, id));
  if (!r) throw new NotFoundError("İkram kaydı bulunamadı.");
  await eventOf(db, actor, r.eventId, true);
  await db.delete(cateringPlans).where(eq(cateringPlans.id, id));
  await audit(db, actor, r.eventId, "budget.catering_deleted", "catering_plan", id);
  return { eventId: r.eventId };
}
