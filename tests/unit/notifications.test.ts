import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { announcements, applications, emailOutbox, events, games, teamMembers, teams } from "@/server/db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import { deliverOutbox, type MailMessage } from "@/server/services/admission";
import { getLandingData } from "@/server/services/events";
import { updateEventSettings } from "@/server/services/event-settings";
import {
  deleteAnnouncement, dispatchAnnouncements, listAnnouncementsAdmin, listTemplates, markAllRead, markRead, myNotifications, resetTemplate, saveAnnouncement, saveTemplate, sendReminders, unreadCount,
} from "@/server/services/notifications";
import { checkTemplate, renderMail } from "@/lib/mail-templates";
import { freshDb, insertApplication, makeUser } from "../helpers";

const T0 = new Date("2027-02-10T09:00:00Z");
const later = new Date("2027-02-11T09:00:00Z");
const ann = (o: Record<string, unknown> = {}) => ({ title: "Jam finali", body: "48 saat, tek tema.", audience: [], isPublic: false, sendEmail: false, publishedAt: "", publishNow: false, ...o });

describe("şablonlar (FR-14.2)", () => {
  it("yer tutucu, koşullu bölüm ve mutlak bağlantı", () => {
    const r = renderMail("application_accepted", { name: "Deniz", event: "DJ", deadline: "12 Şubat", activation: "/aktivasyon?t=x" }, null, "https://dino.test");
    expect(r.subject).toBe("DJ: kabul edildin!");
    expect(r.text).toContain("https://dino.test/aktivasyon?t=x");
    const r2 = renderMail("application_accepted", { name: "Deniz", event: "DJ", deadline: "12 Şubat", activation: "" }, null, "https://dino.test");
    expect(r2.text).not.toContain("etkinleştir");
  });
  it("denetim: bilinmeyen alan, kapanmamış bölüm, silinen bağlantı, çok satırlı konu", () => {
    expect(checkTemplate("reminder_inputs", "Konu {{password}}", "{{link}}").subject).toBeTruthy();
    expect(checkTemplate("reminder_inputs", "Konu", "{{#name}}merhaba {{link}}").body).toBeTruthy();
    expect(checkTemplate("reminder_inputs", "Konu", "Bağlantı yok").body?.[0]).toContain("{{link}}");
    expect(checkTemplate("reminder_inputs", "Konu\nikinci", "{{link}}").subject).toBeTruthy();
    expect(checkTemplate("reminder_inputs", "{{event}} hatırlatma", "Merhaba {{name}} {{link}}")).toEqual({});
  });
});

describe("duyuru ve bildirim (FR-14.1, FR-14.2)", () => {
  let db: Db; let ev: string; let other: string; let org: Actor; let p1: Actor; let p2: Actor; let egt: Actor; let juri: Actor; let outsider: Actor; let otherOrg: Actor;

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    // Tohumdaki örnek duyurular sayımları bozmasın.
    await db.delete(announcements);
    other = (await db.select({ id: events.id }).from(events).where(eq(events.status, "archived")))[0]!.id;
    const u = async (e: string, roles: { role: "organizer" | "participant" | "instructor" | "jury"; eventId: string }[]) => loadActor(db, (await makeUser(db, e, roles)).id);
    org = await u("n-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }]);
    p1 = await u("n-p1@ogr.balikesir.edu.tr", [{ role: "participant", eventId: ev }]);
    p2 = await u("n-p2@ogr.balikesir.edu.tr", [{ role: "participant", eventId: ev }]);
    egt = await u("n-egt@balikesir.edu.tr", [{ role: "instructor", eventId: ev }]);
    juri = await u("n-juri@balikesir.edu.tr", [{ role: "jury", eventId: ev }]);
    outsider = await u("n-dis@ogr.balikesir.edu.tr", [{ role: "participant", eventId: other }]);
    otherOrg = await u("n-org2@balikesir.edu.tr", [{ role: "organizer", eventId: other }]);
  });

  it("yetki ve doğrulama", async () => {
    await expect(saveAnnouncement(db, p1, ev, ann(), null, T0)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(saveAnnouncement(db, otherOrg, ev, ann(), null, T0)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(saveAnnouncement(db, org, ev, ann({ title: "x" }), null, T0)).rejects.toBeInstanceOf(ValidationError);
    await expect(saveAnnouncement(db, org, ev, ann({ audience: ["admin"] }), null, T0)).rejects.toBeInstanceOf(ValidationError);
  });

  it("hedefleme: yalnızca seçilen roller görür; taslak ve planlı görünmez; başka etkinlik görmez", async () => {
    const draft = await saveAnnouncement(db, org, ev, ann({ title: "Taslak duyuru" }), null, T0);
    const planned = await saveAnnouncement(db, org, ev, ann({ title: "Planlı duyuru", publishedAt: later.toISOString() }), null, T0);
    const juryOnly = await saveAnnouncement(db, org, ev, ann({ title: "Jüri toplantısı", audience: ["jury"], publishNow: true }), null, T0);
    const all = await saveAnnouncement(db, org, ev, ann({ title: "Herkese duyuru", publishNow: true }), null, T0);
    expect([draft.state, planned.state, juryOnly.state, all.state]).toEqual(["draft", "scheduled", "published", "published"]);
    const t = async (a: Actor, at = T0) => (await myNotifications(db, a, at)).map((n) => n.title);
    expect(await t(p1)).toEqual(["Herkese duyuru"]);
    expect(await t(juri)).toEqual(expect.arrayContaining(["Herkese duyuru", "Jüri toplantısı"]));
    expect(await t(egt)).not.toContain("Jüri toplantısı");
    expect(await t(outsider)).not.toContain("Herkese duyuru");
    expect(await t(p1, later)).toEqual(expect.arrayContaining(["Planlı duyuru", "Herkese duyuru"]));
    expect(await t(p1, later)).not.toContain("Taslak duyuru");
  });

  it("vitrin yalnızca herkese açık ve yayınlanmış duyuruyu gösterir", async () => {
    const past = new Date(Date.now() - 1000);
    await saveAnnouncement(db, org, ev, ann({ title: "Vitrin duyurusu", isPublic: true, publishNow: true }), null, past);
    await saveAnnouncement(db, org, ev, ann({ title: "İç duyuru", isPublic: false, publishNow: true }), null, past);
    const landing = await getLandingData(db);
    const titles = landing?.news.map((n: { title: string }) => n.title) ?? [];
    expect(titles).toContain("Vitrin duyurusu");
    expect(titles).not.toContain("İç duyuru");
  });

  it("okunma: kişi başına; görünmeyeni okuyamaz; tümünü okundu say", async () => {
    // Görünenler: "Herkese duyuru" + vitrin testinin iki duyurusu.
    expect(await unreadCount(db, p1, T0)).toBe(3);
    const [n] = await myNotifications(db, p1, T0);
    expect(n!.title).toBe("Herkese duyuru");
    await markRead(db, p1, n!.id, T0);
    await markRead(db, p1, n!.id, T0);
    expect(await unreadCount(db, p1, T0)).toBe(2);
    expect(await unreadCount(db, p2, T0)).toBe(3);
    const jury = (await myNotifications(db, juri, T0)).find((x) => x.title === "Jüri toplantısı")!;
    await expect(markRead(db, p1, jury.id, T0)).rejects.toBeInstanceOf(NotFoundError);
    expect(await markAllRead(db, juri, T0)).toBe(4);
    expect(await unreadCount(db, juri, T0)).toBe(0);
    const list = await listAnnouncementsAdmin(db, org, ev, T0);
    const herkese = list.find((a) => a.title === "Herkese duyuru")!;
    expect(herkese.reads).toBe(2);
    expect(herkese.recipients).toBe(5);
    expect(list.find((a) => a.title === "Jüri toplantısı")!.recipients).toBe(1);
  });

  it("e-posta: hemen yayınlananda bir kez kuyruğa girer; planlı olan zamanı gelince; gönderilmiş duyuru kilitli", async () => {
    const now = await saveAnnouncement(db, org, ev, ann({ title: "Acil: salon değişti", audience: ["participant"], sendEmail: true, publishNow: true }), null, T0);
    expect(now.emailed).toBe(2);
    expect(await dispatchAnnouncements(db, T0)).toBe(0);
    const plan = await saveAnnouncement(db, org, ev, ann({ title: "Yarın erken başlıyoruz", sendEmail: true, publishedAt: later.toISOString() }), null, T0);
    expect(plan.emailed).toBe(0);
    expect(await dispatchAnnouncements(db, T0)).toBe(0);
    const [a, b] = await Promise.all([dispatchAnnouncements(db, later), dispatchAnnouncements(db, later)]);
    expect(a + b).toBe(5);
    const mails = await db.select().from(emailOutbox).where(eq(emailOutbox.template, "announcement"));
    expect(mails).toHaveLength(7);
    await expect(saveAnnouncement(db, org, ev, ann({ title: "Düzeltme" }), now.id, later)).rejects.toBeInstanceOf(ConflictError);
    await expect(deleteAnnouncement(db, org, now.id)).rejects.toBeInstanceOf(ConflictError);
    const d = await saveAnnouncement(db, org, ev, ann({ title: "Silinecek" }), null, T0);
    await expect(deleteAnnouncement(db, p1, d.id)).rejects.toBeInstanceOf(ForbiddenError);
    await deleteAnnouncement(db, org, d.id);
  });

  it("şablon: organizatör özelleştirir, teslimde kullanılır, varsayılana döner", async () => {
    await expect(saveTemplate(db, p1, ev, "announcement", { subject: "Konu", body: "{{body}} gövde" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(saveTemplate(db, org, ev, "password_reset", { subject: "Konu", body: "{{link}} gövde metni" })).rejects.toBeInstanceOf(NotFoundError);
    await expect(saveTemplate(db, org, ev, "announcement", { subject: "Konu {{secret}}", body: "{{body}} gövde metni" })).rejects.toBeInstanceOf(ValidationError);
    await saveTemplate(db, org, ev, "announcement", { subject: "[DINO] {{title}}", body: "Selam!\n\n{{body}}\n\n{{link}}" });
    expect((await listTemplates(db, org, ev)).find((t) => t.key === "announcement")).toMatchObject({ custom: true, subject: "[DINO] {{title}}" });
    const sent: MailMessage[] = [];
    await deliverOutbox(db, { transport: { send: async (m) => { sent.push(m); } }, now: later, limit: 50 });
    const m = sent.find((x) => x.template === "announcement")!;
    expect(m.subject).toMatch(/^\[DINO\] /);
    expect(m.text).toContain("Selam!");
    await resetTemplate(db, org, ev, "announcement");
    expect((await listTemplates(db, org, ev)).find((t) => t.key === "announcement")!.custom).toBe(false);
  });

  it("hatırlatma: pencerede bir kez; ayar 0 ise kapalı; tamamlayan almaz", async () => {
    const jamEnd = new Date("2027-02-16T09:00:00Z");
    await db.update(events).set({ status: "published", inputsCloseAt: new Date("2027-02-12T09:00:00Z"), themeRevealAt: new Date("2027-02-13T09:00:00Z"), inputsDrawnAt: null, jamEndsAt: jamEnd }).where(eq(events.id, ev));
    // Onay hatırlatması: kabul edilmiş, onay vermemiş aday
    const app = await insertApplication(db, ev, { status: "accepted", userId: p2.userId, confirmDeadline: new Date("2027-02-11T18:00:00Z") });
    const reminders = (t: string) => db.select().from(emailOutbox).where(and(eq(emailOutbox.template, t), eq(emailOutbox.eventId, ev)));
    expect((await sendReminders(db, new Date("2027-02-10T12:00:00Z"))).confirm).toBe(0);
    expect((await sendReminders(db, new Date("2027-02-10T19:00:00Z"))).confirm).toBe(1);
    expect((await sendReminders(db, new Date("2027-02-10T20:00:00Z"))).confirm).toBe(0);
    await db.update(applications).set({ status: "confirmed" }).where(eq(applications.id, app.id));
    // Girdi hatırlatması: iki katılımcı da eksik
    expect((await sendReminders(db, new Date("2027-02-11T10:00:00Z"))).inputs).toBe(2);
    expect((await sendReminders(db, new Date("2027-02-11T11:00:00Z"))).inputs).toBe(0);
    expect((await reminders("reminder_inputs"))[0]!.payload).toMatchObject({ link: "/girdiler" });
    // Teslim: ayar 0 → kapalı; açınca yalnızca kesinleşmemiş takımın üyeleri
    const [t1, t2] = await db.insert(teams).values([{ eventId: ev, name: "Bitti", position: 1 }, { eventId: ev, name: "Sürüyor", position: 2 }]).returning();
    await db.insert(teamMembers).values([{ teamId: t1!.id, userId: p1.userId, eventId: ev }, { teamId: t2!.id, userId: p2.userId, eventId: ev }]);
    await db.insert(games).values({ teamId: t1!.id, eventId: ev, title: "Biten oyun", status: "submitted" });
    await updateEventSettings(db, org, ev, "reminders", { confirmHours: 24, inputsHours: 24, submissionHours: 0 });
    expect((await sendReminders(db, new Date("2027-02-16T08:00:00Z"))).submission).toBe(0);
    await updateEventSettings(db, org, ev, "reminders", { confirmHours: 24, inputsHours: 24, submissionHours: 3 });
    expect((await sendReminders(db, new Date("2027-02-16T08:00:00Z"))).submission).toBe(1);
    expect((await reminders("reminder_submission"))[0]!.payload).toMatchObject({ team: "Sürüyor" });
  });
});
