import { asc, count, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { can, type Actor } from "../auth/can";
import type { Db } from "../db/client";
import {
  applications, auditLogs, eventFaqs, eventFormFields, eventRoleAssignments, eventSettings, eventStages, eventThemes, events,
} from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, isUniqueViolation } from "../errors";
import { parse } from "./validation";
import { eventColumns, type EventRow } from "./event-columns";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

async function loadManaged(db: Db | Tx, actor: Actor, eventId: string, { write = true } = {}) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const [event] = await db.select(eventColumns).from(events).where(eq(events.id, eventId));
  if (!event) throw new NotFoundError("Etkinlik bulunamadı.");
  if (write && event.status === "archived") throw new ConflictError("Arşivlenmiş etkinlik salt okunur.");
  return event;
}

const audit = (db: Db | Tx, actor: Actor, eventId: string, action: string, data?: Record<string, unknown>) =>
  db.insert(auditLogs).values({ actorId: actor.userId, eventId, action, entity: "event", entityId: eventId, data });

export async function listManagedEvents(db: Db, actor: Actor) {
  const cols = { id: events.id, slug: events.slug, name: events.name, year: events.year, status: events.status };
  if (can(actor, "system.manage")) return db.select(cols).from(events).orderBy(desc(events.year));
  const ids = actor.roles.filter((r) => r.role === "organizer" && r.eventId).map((r) => r.eventId!);
  if (!ids.length) return [];
  return db.select(cols).from(events).where(inArray(events.id, ids)).orderBy(desc(events.year));
}

export async function getEventForEdit(db: Db, actor: Actor, eventId: string) {
  const event = await loadManaged(db, actor, eventId, { write: false });
  const [stages, faqs, themes, [{ n: applicationCount } = { n: 0 }]] = await Promise.all([
    db.select().from(eventStages).where(eq(eventStages.eventId, eventId)).orderBy(asc(eventStages.position)),
    db.select().from(eventFaqs).where(eq(eventFaqs.eventId, eventId)).orderBy(asc(eventFaqs.position)),
    db.select().from(eventThemes).where(eq(eventThemes.eventId, eventId)).orderBy(desc(eventThemes.version)),
    db.select({ n: count() }).from(applications).where(eq(applications.eventId, eventId)),
  ]);
  return { event, stages, faqs, themes, applicationCount, readOnly: event.status === "archived" };
}

const optDate = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.date({ error: "Geçerli bir tarih gir." }).nullable());
const optText = (max: number) => z.string().trim().max(max, `En çok ${max} karakter.`).optional().nullable().transform((v) => v || null);
const optQuota = z.preprocess((v) => (v === "" || v == null ? null : v),
  z.coerce.number().int("Tam sayı olmalı.").min(0, "En az 0.").max(500, "En fazla 500.").nullable());
export const eventInfoInput = z.object({
  name: z.string().trim().min(3, "En az 3 karakter.").max(80),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Küçük harf, rakam ve tire kullan.").max(60),
  year: z.coerce.number().int().min(2020).max(2100),
  tagline: z.string().trim().max(160).nullable().optional().transform((v) => v || null),
  quota: z.coerce.number().int("Tam sayı olmalı.").min(1, "En az 1.").max(500, "En fazla 500."),
  programmerQuota: optQuota.optional(), designerQuota: optQuota.optional(),
  location: optText(160),
  contactEmail: z.string().trim().max(120).optional().nullable().transform((v) => v || null)
    .refine((v) => v === null || /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v), "Geçerli bir e-posta adresi gir."),
  rules: optText(4000),
  applicationOpensAt: optDate, applicationClosesAt: optDate, jamStartsAt: optDate, jamEndsAt: optDate, themeRevealAt: optDate,
}).refine((v) => (v.programmerQuota == null) === (v.designerQuota == null),
  { message: "Programcı ve tasarımcı kontenjanını birlikte gir ya da ikisini de boş bırak.", path: ["designerQuota"] })
  .refine((v) => v.programmerQuota == null || v.designerQuota == null || v.programmerQuota + v.designerQuota === v.quota,
    { message: "Programcı + tasarımcı kontenjanı toplam kontenjana eşit olmalı.", path: ["quota"] })
  .refine((v) => !v.applicationOpensAt || !v.applicationClosesAt || v.applicationClosesAt > v.applicationOpensAt,
  { message: "Kapanış açılıştan sonra olmalı.", path: ["applicationClosesAt"] })
  .refine((v) => !v.jamStartsAt || !v.jamEndsAt || v.jamEndsAt > v.jamStartsAt, { message: "Jam bitişi başlangıçtan sonra olmalı.", path: ["jamEndsAt"] });

export async function updateEventInfo(db: Db, actor: Actor, eventId: string, raw: z.input<typeof eventInfoInput>) {
  const input = parse(eventInfoInput, raw);
  await loadManaged(db, actor, eventId);
  try {
    await db.update(events).set(input).where(eq(events.id, eventId));
  } catch (err) {
    if (isUniqueViolation(err)) throw new ConflictError("Bu kısa ad (slug) başka bir etkinlikte kullanılıyor.");
    throw err;
  }
  await audit(db, actor, eventId, "event.updated");
}

const TRANSITIONS: Record<string, string[]> = { draft: ["published"], published: ["archived", "draft"], archived: [] };

export async function setEventStatus(db: Db, actor: Actor, eventId: string, to: "draft" | "published" | "archived") {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  await db.transaction(async (tx) => {
    const [event] = await tx.select(eventColumns).from(events).where(eq(events.id, eventId)).for("update");
    if (!event) throw new NotFoundError("Etkinlik bulunamadı.");
    if (!TRANSITIONS[event.status]!.includes(to)) throw new ConflictError("Bu durum geçişine izin verilmiyor.");
    if (to === "published") {
      const missing = (await publishBlockers(tx, event));
      if (missing.length) throw new ConflictError(`Yayına almak için eksikler: ${missing.join(", ")}.`);
    }
    if (to === "draft") {
      const [{ n } = { n: 0 }] = await tx.select({ n: count() }).from(applications).where(eq(applications.eventId, eventId));
      if (n > 0) throw new ConflictError("Başvuru almış etkinlik taslağa döndürülemez; arşivleyebilirsin.");
    }
    await tx.update(events).set({ status: to }).where(eq(events.id, eventId));
    await audit(tx, actor, eventId, "event.status_changed", { from: event.status, to });
  });
}

export async function publishBlockers(db: Db | Tx, event: EventRow) {
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(eventStages).where(eq(eventStages.eventId, event.id));
  return [
    !event.applicationOpensAt || !event.applicationClosesAt ? "başvuru tarihleri" : null,
    n === 0 ? "en az bir aşama" : null,
  ].filter((x): x is string => !!x);
}

const copyInput = z.object({
  name: z.string().trim().min(3).max(80),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Küçük harf, rakam ve tire kullan.").max(60),
  year: z.coerce.number().int().min(2020).max(2100),
});

/** Etkinliği yeni yıla kopyalar (FR-02.1). Tarihler yıl farkı kadar kayar; başvurular kopyalanmaz. */
export async function copyEvent(db: Db, actor: Actor, sourceId: string, raw: z.input<typeof copyInput>) {
  const input = parse(copyInput, raw);
  const src = await loadManaged(db, actor, sourceId, { write: false });
  const shift = (d: Date | null) => {
    if (!d) return null;
    const x = new Date(d);
    x.setUTCFullYear(x.getUTCFullYear() + (input.year - src.year));
    return x;
  };
  try {
    return await db.transaction(async (tx) => {
      const [ev] = await tx.insert(events).values({
        slug: input.slug, name: input.name, year: input.year, status: "draft", tagline: src.tagline, quota: src.quota, programmerQuota: src.programmerQuota, designerQuota: src.designerQuota,
        location: src.location, contactEmail: src.contactEmail, rules: src.rules,
        applicationOpensAt: shift(src.applicationOpensAt), applicationClosesAt: shift(src.applicationClosesAt),
        jamStartsAt: shift(src.jamStartsAt), jamEndsAt: shift(src.jamEndsAt), themeRevealAt: shift(src.themeRevealAt), jamTheme: null,
      }).returning();
      const id = ev!.id;
      const stages = await tx.select().from(eventStages).where(eq(eventStages.eventId, sourceId));
      if (stages.length) await tx.insert(eventStages).values(stages.map((s) => ({ eventId: id, position: s.position, code: s.code, title: s.title, startsAt: shift(s.startsAt)!, endsAt: shift(s.endsAt)! })));
      const fields = await tx.select().from(eventFormFields).where(eq(eventFormFields.eventId, sourceId));
      if (fields.length) await tx.insert(eventFormFields).values(fields.map(({ id: _i, eventId: _e, ...f }) => ({ ...f, eventId: id })));
      const faqs = await tx.select().from(eventFaqs).where(eq(eventFaqs.eventId, sourceId));
      if (faqs.length) await tx.insert(eventFaqs).values(faqs.map(({ id: _i, eventId: _e, ...f }) => ({ ...f, eventId: id })));
      const [settings] = await tx.select().from(eventSettings).where(eq(eventSettings.eventId, sourceId));
      if (settings) await tx.insert(eventSettings).values({ eventId: id, settings: settings.settings, updatedBy: actor.userId });
      const [theme] = src.currentThemeId ? await tx.select().from(eventThemes).where(eq(eventThemes.id, src.currentThemeId)) : [];
      const [t1] = await tx.insert(eventThemes).values({ eventId: id, version: 1, tokens: theme?.tokens ?? {} }).returning();
      await tx.update(events).set({ currentThemeId: t1!.id }).where(eq(events.id, id));
      if (!can(actor, "system.manage")) await tx.insert(eventRoleAssignments).values({ userId: actor.userId, eventId: id, role: "organizer" });
      await audit(tx, actor, id, "event.copied", { from: sourceId });
      return ev!;
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new ConflictError("Bu kısa ad (slug) başka bir etkinlikte kullanılıyor.");
    throw err;
  }
}

const stagesInput = z.array(z.object({
  code: z.string().trim().min(1, "Kod gerekli.").max(10), title: z.string().trim().min(2, "Başlık gerekli.").max(80),
  startsAt: z.coerce.date({ error: "Geçerli bir tarih gir." }), endsAt: z.coerce.date({ error: "Geçerli bir tarih gir." }),
}).refine((s) => s.endsAt > s.startsAt, { message: "Bitiş başlangıçtan sonra olmalı.", path: ["endsAt"] })).max(20);

export async function replaceStages(db: Db, actor: Actor, eventId: string, raw: z.input<typeof stagesInput>) {
  const list = parse(stagesInput, raw, "Aşamalarda düzeltilmesi gereken satırlar var.");
  await loadManaged(db, actor, eventId);
  await db.transaction(async (tx) => {
    await tx.delete(eventStages).where(eq(eventStages.eventId, eventId));
    if (list.length) await tx.insert(eventStages).values(list.map((s, i) => ({ ...s, eventId, position: i + 1 })));
    await audit(tx, actor, eventId, "event.stages_replaced", { count: list.length });
  });
}

const faqsInput = z.array(z.object({
  question: z.string().trim().min(3, "Soru gerekli.").max(200), answer: z.string().trim().min(2, "Yanıt gerekli.").max(1500),
})).max(30);

export async function replaceFaqs(db: Db, actor: Actor, eventId: string, raw: z.input<typeof faqsInput>) {
  const list = parse(faqsInput, raw, "SSS satırlarında düzeltilmesi gereken yerler var.");
  await loadManaged(db, actor, eventId);
  await db.transaction(async (tx) => {
    await tx.delete(eventFaqs).where(eq(eventFaqs.eventId, eventId));
    if (list.length) await tx.insert(eventFaqs).values(list.map((f, i) => ({ ...f, eventId, position: i + 1 })));
    await audit(tx, actor, eventId, "event.faqs_replaced", { count: list.length });
  });
}

const RESERVED = new Set(["eventId", "studentNo", "fullName", "email", "phone", "faculty", "department", "classYear", "githubUrl", "motivation", "transcript", "kvkkConsent"]);
const fieldsInput = z.array(z.object({
  key: z.string().trim().regex(/^[a-z][a-z0-9_]{1,39}$/, "Anahtar küçük harfle başlamalı; harf, rakam, alt çizgi (2–40)."),
  label: z.string().trim().min(2, "Etiket gerekli.").max(120),
  type: z.enum(["text", "textarea", "select", "checkbox", "url"]),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  help: z.string().trim().max(200).nullable().optional().transform((v) => v || null),
}).refine((f) => f.type !== "select" || f.options.length >= 2, { message: "Liste alanı en az iki seçenek ister.", path: ["options"] }))
  .max(20)
  .refine((l) => new Set(l.map((f) => f.key)).size === l.length, { message: "Aynı anahtar iki kez kullanılmış." })
  .refine((l) => l.every((f) => !RESERVED.has(f.key)), { message: "Bu anahtar standart form alanlarından biri." });

/** Başvuru formunun dinamik alanları (FR-03.4). Eski yanıtlar başvurularda korunur. */
export async function replaceFormFields(db: Db, actor: Actor, eventId: string, raw: z.input<typeof fieldsInput>) {
  const list = parse(fieldsInput, raw, "Form alanlarında düzeltilmesi gereken satırlar var.");
  await loadManaged(db, actor, eventId);
  await db.transaction(async (tx) => {
    await tx.delete(eventFormFields).where(eq(eventFormFields.eventId, eventId));
    if (list.length) await tx.insert(eventFormFields).values(list.map((f, i) => ({ ...f, options: f.type === "select" ? f.options : [], eventId, position: i + 1 })));
    await audit(tx, actor, eventId, "event.form_fields_replaced", { count: list.length });
  });
}

export async function listFormFields(db: Db, actor: Actor, eventId: string) {
  await loadManaged(db, actor, eventId, { write: false });
  return db.select().from(eventFormFields).where(eq(eventFormFields.eventId, eventId)).orderBy(asc(eventFormFields.position));
}


