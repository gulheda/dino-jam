import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { applications, eventFormFields, eventRoleAssignments, eventStages, eventThemes, events } from "@/server/db/schema";
import { ConflictError, ForbiddenError, ValidationError } from "@/server/errors";
import { themeStyle } from "@/lib/theme";
import { getApplicationForm } from "@/server/services/application";
import { loadActor } from "@/server/services/auth";
import {
  copyEvent, listManagedEvents, replaceFaqs, replaceFormFields, replaceStages, setEventStatus, updateEventInfo,
} from "@/server/services/event-admin";
import { getEventSettings, updateEventSettings } from "@/server/services/event-settings";
import { getLandingData, getThemeById, publishThemeVersion } from "@/server/services/events";
import { freshDb, makeUser } from "../helpers";

describe("etkinlik yönetimi (FR-02)", () => {
  let db: Db;
  const ev: Record<string, typeof events.$inferSelect> = {};
  let org: Actor; let admin: Actor;

  beforeAll(async () => {
    db = await freshDb();
    for (const e of await db.select().from(events)) ev[e.slug.slice(-4)] = e;
    org = await loadActor(db, (await makeUser(db, "org@balikesir.edu.tr", [{ role: "organizer", eventId: ev["2027"]!.id }])).id);
    admin = await loadActor(db, (await makeUser(db, "admin@balikesir.edu.tr", [{ role: "admin", eventId: null }])).id);
  });

  it("organizatör yalnızca kendi etkinliklerini görür, admin hepsini", async () => {
    expect((await listManagedEvents(db, org)).map((e) => e.slug)).toEqual(["dino-jam-2027"]);
    expect(await listManagedEvents(db, admin)).toHaveLength(3);
  });

  it("bilgi güncelleme: slug çakışması 409, tarih sırası 422, arşiv 409, yetkisiz 403", async () => {
    const base = { name: "DINO JAM 2027", slug: "dino-jam-2027", year: 2027, tagline: "Yeni slogan", quota: 45,
      applicationOpensAt: new Date("2027-01-01"), applicationClosesAt: new Date("2027-01-20"), jamStartsAt: null, jamEndsAt: null, themeRevealAt: null };
    await updateEventInfo(db, org, ev["2027"]!.id, base);
    expect((await db.select().from(events).where(eq(events.id, ev["2027"]!.id)))[0]!.quota).toBe(45);
    await expect(updateEventInfo(db, org, ev["2027"]!.id, { ...base, slug: "dino-jam-2026" })).rejects.toBeInstanceOf(ConflictError);
    await expect(updateEventInfo(db, org, ev["2027"]!.id, { ...base, applicationClosesAt: new Date("2026-12-01") })).rejects.toBeInstanceOf(ValidationError);
    await expect(updateEventInfo(db, admin, ev["2025"]!.id, { ...base, slug: "x-2025" })).rejects.toBeInstanceOf(ConflictError);
    await expect(updateEventInfo(db, org, ev["2026"]!.id, { ...base, slug: "y-2026" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("durum geçişleri: arşivden çıkılmaz; başvurusu olan etkinlik taslağa dönmez", async () => {
    await expect(setEventStatus(db, admin, ev["2025"]!.id, "published")).rejects.toBeInstanceOf(ConflictError);
    await db.insert(applications).values({ eventId: ev["2027"]!.id, studentNo: "202000001", fullName: "A B", email: "a@ogr.balikesir.edu.tr",
      phone: "05550000000", faculty: "F", department: "D", classYear: 2, motivation: "x".repeat(25) });
    await expect(setEventStatus(db, org, ev["2027"]!.id, "draft")).rejects.toBeInstanceOf(ConflictError);
    await setEventStatus(db, admin, ev["2026"]!.id, "published");
    expect((await db.select().from(events).where(eq(events.id, ev["2026"]!.id)))[0]!.status).toBe("published");
  });

  it("aşama listesi: bitiş başlangıçtan önceyse 422; geçerli liste tamamen değişir", async () => {
    const id = ev["2027"]!.id;
    await expect(replaceStages(db, org, id, [{ code: "1", title: "Başvuru", startsAt: new Date("2027-02-02"), endsAt: new Date("2027-02-01") }]))
      .rejects.toBeInstanceOf(ValidationError);
    await replaceStages(db, org, id, [
      { code: "1-1", title: "Başvuru", startsAt: new Date("2027-01-01"), endsAt: new Date("2027-01-20") },
      { code: "1-2", title: "Seçim", startsAt: new Date("2027-01-20"), endsAt: new Date("2027-01-25") },
    ]);
    const rows = await db.select().from(eventStages).where(eq(eventStages.eventId, id));
    expect(rows.map((r) => r.code).sort()).toEqual(["1-1", "1-2"]);
  });

  it("SSS vitrine düşer", async () => {
    await replaceFaqs(db, admin, ev["2026"]!.id, [{ question: "Ücretli mi?", answer: "Hayır, ücretsiz." }]);
    const landing = await getLandingData(db);
    expect(landing.event?.slug).toBe("dino-jam-2027");
    await replaceFaqs(db, org, ev["2027"]!.id, [{ question: "Kimler başvurabilir?", answer: "BAÜN öğrencileri." }]);
    expect((await getLandingData(db)).faqs.map((f) => f.question)).toEqual(["Kimler başvurabilir?"]);
  });

  it("form alanları: çift anahtar ve tek seçenekli liste 422; geçerli liste başvuru formuna yansır", async () => {
    const id = ev["2027"]!.id;
    const f = (key: string, extra = {}) => ({ key, label: key, type: "text" as const, required: false, options: [], help: null, ...extra });
    await expect(replaceFormFields(db, org, id, [f("a"), f("a")])).rejects.toBeInstanceOf(ValidationError);
    await expect(replaceFormFields(db, org, id, [f("sec", { type: "select", options: ["Tek"] })])).rejects.toBeInstanceOf(ValidationError);
    await expect(replaceFormFields(db, org, id, [f("Kötü Anahtar")])).rejects.toBeInstanceOf(ValidationError);
    await replaceFormFields(db, org, id, [f("discord", { label: "Discord kullanıcı adı" }), f("laptop", { type: "select", required: true, options: ["Evet", "Hayır"] })]);
    expect((await getApplicationForm(db, "dino-jam-2027", new Date("2027-01-10"))).fields.map((x) => x.key)).toEqual(["discord", "laptop"]);
  });

  it("kopyalama: taslak, tarihler yıl farkı kadar kayar, alanlar/ayarlar/tema kopyalanır, başvurular kopyalanmaz", async () => {
    const src = ev["2027"]!.id;
    await updateEventSettings(db, org, src, "teams", { minSize: 2, maxSize: 4 });
    await publishThemeVersion(db, org, src, { "color-accent-glow": "#FF00AA" });
    const copy = await copyEvent(db, org, src, { name: "DINO JAM 2028", slug: "dino-jam-2028", year: 2028 });
    const [row] = await db.select().from(events).where(eq(events.id, copy.id));
    expect(row!.status).toBe("draft");
    expect(row!.applicationOpensAt!.getUTCFullYear()).toBe(2028);
    const stages = await db.select().from(eventStages).where(eq(eventStages.eventId, copy.id));
    expect(stages.every((s) => s.startsAt.getUTCFullYear() === 2028)).toBe(true);
    expect((await db.select().from(eventFormFields).where(eq(eventFormFields.eventId, copy.id))).map((x) => x.key).sort()).toEqual(["discord", "laptop"]);
    expect((await getEventSettings(db, copy.id)).teams).toEqual({ minSize: 2, maxSize: 4, minDesigners: 1 });
    const theme = await getThemeById(db, row!.currentThemeId!);
    expect(theme!.version).toBe(1);
    expect(theme!.tokens["color-accent-glow"]).toBe("#FF00AA");
    expect(await db.select().from(applications).where(eq(applications.eventId, copy.id))).toHaveLength(0);
    const roles = await db.select().from(eventRoleAssignments).where(and(eq(eventRoleAssignments.userId, org.userId), eq(eventRoleAssignments.eventId, copy.id)));
    expect(roles.map((r) => r.role)).toEqual(["organizer"]);
    await expect(copyEvent(db, org, src, { name: "Kopya etkinlik", slug: "dino-jam-2028", year: 2028 })).rejects.toBeInstanceOf(ConflictError);
    await expect(copyEvent(db, org, ev["2026"]!.id, { name: "Başka kopya", slug: "y-2029", year: 2029 })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("tema: izinsiz anahtar ve düşük kontrast 422; font ve düzen izinli değerlerle kaydedilir", async () => {
    const id = ev["2027"]!.id;
    await expect(publishThemeVersion(db, org, id, { "color-text": "#000000" })).rejects.toBeInstanceOf(ValidationError);
    await expect(publishThemeVersion(db, org, id, { "color-bg-night": "#EEEEEE" })).rejects.toThrow(/kontrast/i);
    await expect(publishThemeVersion(db, org, id, { "font-display": "Comic Sans" })).rejects.toBeInstanceOf(ValidationError);
    const t = await publishThemeVersion(db, org, id, { "color-accent-glow": "#8CFF3F", "font-display": "silkscreen", layout: "sade" });
    const [stored] = await db.select().from(eventThemes).where(eq(eventThemes.id, t.id));
    expect(stored!.tokens).toEqual({ "color-accent-glow": "#8CFF3F", "font-display": "silkscreen", layout: "sade" });
    const style = themeStyle(stored!.tokens) as Record<string, string>;
    expect(style["--font-display"]).toContain("Silkscreen");
    expect(style["--color-accent-glow"]).toBe("#8CFF3F");
  });
});
