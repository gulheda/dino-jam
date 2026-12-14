import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { auditLogs, eventFaqs, eventRoleAssignments, events, trainingSessions, users } from "@/server/db/schema";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { getArchivedEvent } from "@/server/services/archive";
import { loadActor } from "@/server/services/auth";
import { updateEventInfo } from "@/server/services/event-admin";
import { updateEventSettings } from "@/server/services/event-settings";
import { getLandingData } from "@/server/services/events";
import { eventStaff, getProfile, updateProfile } from "@/server/services/profile";
import { freshDb, makeUser } from "../helpers";

/** FEAT-24: ödev 01 (profil), 02 (konum/iletişim/kurallar, ekip, görünürlük, yayın ön izlemesi), 18 (arşivde ekip, program, sponsor, tema). */
describe("etkinlik bilgisi, ekip, görünürlük, ön izleme ve profil", () => {
  let db: Db; let ev: string; let org: Actor; let otherOrg: Actor; let instructorId: string;
  const info = { name: "DINO JAM 2027", slug: "dino-jam-2027", year: 2027, quota: 40, applicationOpensAt: new Date("2026-01-01"), applicationClosesAt: new Date("2098-01-01"), jamStartsAt: null, jamEndsAt: null, themeRevealAt: null };

  beforeAll(async () => {
    db = await freshDb();
    const evs = await db.select().from(events);
    ev = evs.find((e) => e.slug === "dino-jam-2027")!.id;
    const ev26 = evs.find((e) => e.slug === "dino-jam-2026")!.id;
    org = await loadActor(db, (await makeUser(db, "bilgi.org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    otherOrg = await loadActor(db, (await makeUser(db, "baska.org@balikesir.edu.tr", [{ role: "organizer", eventId: ev26 }])).id);
    instructorId = (await makeUser(db, "egitmen.x@balikesir.edu.tr", [{ role: "instructor", eventId: ev }])).id;
  });

  it("konum, iletişim e-postası ve kurallar kaydedilir ve vitrinde görünür; hatalı e-posta reddedilir", async () => {
    await expect(updateEventInfo(db, org, ev, { ...info, contactEmail: "yanlis" })).rejects.toBeInstanceOf(ValidationError);
    await updateEventInfo(db, org, ev, { ...info, location: "Balıkesir Teknokent", contactEmail: "jam@balikesir.edu.tr", rules: "Takım 3–5 kişi." });
    const { event } = await getLandingData(db);
    expect(event).toMatchObject({ location: "Balıkesir Teknokent", contactEmail: "jam@balikesir.edu.tr", rules: "Takım 3–5 kişi." });
  });

  it("profil: kendi adını, telefonunu, unvanını değiştirir; hatalı telefon reddedilir; denetim kaydında değer yok", async () => {
    const me = await loadActor(db, instructorId);
    await expect(updateProfile(db, me, { fullName: "Ece Hoca", phone: "abc", publicProfile: true })).rejects.toBeInstanceOf(ValidationError);
    await updateProfile(db, me, { fullName: "Ece Hoca", phone: "+90 555 222 3344", title: "Unity eğitmeni", bio: "Piksel sanat sever.", publicProfile: true });
    const p = await getProfile(db, me);
    expect(p).toMatchObject({ fullName: "Ece Hoca", phone: "+90 555 222 3344", title: "Unity eğitmeni", isStaff: true });
    const [log] = await db.select().from(auditLogs).where(eq(auditLogs.action, "user.profile_updated"));
    expect(log!.data).toBeNull();
  });

  it("ekip listesi yalnızca profili açık, aktif ekip üyelerini gösterir; e-posta ve telefon dönmez", async () => {
    const hidden = await makeUser(db, "gizli.org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }]);
    await db.update(users).set({ publicProfile: false }).where(eq(users.id, hidden.id));
    const participant = await makeUser(db, "katilimci.acik@ogr.balikesir.edu.tr", [{ role: "participant", eventId: ev }]);
    await db.update(users).set({ publicProfile: true }).where(eq(users.id, participant.id));
    const staff = await eventStaff(db, ev);
    expect(staff.map((s) => s.fullName)).toEqual(["Ece Hoca"]);
    expect(staff[0]).toEqual({ fullName: "Ece Hoca", title: "Unity eğitmeni", bio: "Piksel sanat sever.", roles: ["Eğitmen"] });
    expect(JSON.stringify(await getLandingData(db))).not.toContain("555 222");
    await db.update(users).set({ isActive: false }).where(eq(users.id, instructorId));
    expect(await eventStaff(db, ev)).toHaveLength(0);
    await db.update(users).set({ isActive: true }).where(eq(users.id, instructorId));
  });

  it("görünürlük ayarı kapalı bölümlerin verisi vitrine hiç gelmez", async () => {
    await db.insert(eventFaqs).values({ eventId: ev, question: "Kimler?", answer: "BAÜN öğrencileri.", position: 99 });
    const before = await getLandingData(db);
    expect(before.staff.length).toBeGreaterThan(0);
    expect(before.faqs.length).toBeGreaterThan(0);
    await updateEventSettings(db, org, ev, "visibility", { showQuota: false, showTeam: false, showSponsors: false, showFaq: false, showRules: false });
    const after = await getLandingData(db);
    expect(after).toMatchObject({ staff: [], faqs: [], sponsors: [], visibility: { showQuota: false } });
    expect(after.event!.rules).toBeNull();
    await updateEventSettings(db, org, ev, "visibility", { showQuota: true, showTeam: true, showSponsors: true, showFaq: true, showRules: true });
  });

  it("yayın ön izlemesi: taslak etkinliği yalnızca yönetebilen görür", async () => {
    const [draft] = await db.insert(events).values({ slug: "taslak-onizleme", name: "Taslak Jam", year: 2031, status: "draft", location: "Kampüs" }).returning();
    await db.insert(eventRoleAssignments).values({ userId: org.userId, eventId: draft!.id, role: "organizer" });
    const org2 = await loadActor(db, org.userId);
    await expect(getLandingData(db, new Date(), { eventId: draft!.id, actor: null })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getLandingData(db, new Date(), { eventId: draft!.id, actor: otherOrg })).rejects.toBeInstanceOf(ForbiddenError);
    const p = await getLandingData(db, new Date(), { eventId: draft!.id, actor: org2 });
    expect(p).toMatchObject({ preview: true, event: { name: "Taslak Jam", status: "draft", location: "Kampüs" } });
    expect((await getLandingData(db)).event!.name).toBe("DINO JAM 2027");
    const admin = await loadActor(db, (await makeUser(db, "onizleme.admin@balikesir.edu.tr", [{ role: "admin", eventId: null }])).id);
    await expect(getLandingData(db, new Date(), { eventId: "00000000-0000-0000-0000-000000000000", actor: admin })).rejects.toBeInstanceOf(NotFoundError);
  });

  it("arşiv: konum, eğitim programı ve ekip; yarışma teması yalnızca açıklandıysa", async () => {
    const reveal = new Date("2030-06-01T12:00:00Z");
    const [arc] = await db.insert(events).values({ slug: "arsiv-bilgi", name: "Arşiv Jam", year: 2024, status: "archived", location: "Eski salon", jamTheme: "Yankı", themeRevealAt: reveal }).returning();
    await db.insert(eventRoleAssignments).values({ userId: instructorId, eventId: arc!.id, role: "instructor" });
    await db.insert(trainingSessions).values({ eventId: arc!.id, title: "Godot'a giriş", startsAt: new Date("2024-03-01T09:00:00Z"), endsAt: new Date("2024-03-01T11:00:00Z") });
    const early = await getArchivedEvent(db, "arsiv-bilgi", new Date("2030-01-01"));
    expect(early.event).toMatchObject({ location: "Eski salon", theme: null });
    expect(early.program.map((p) => p.title)).toEqual(["Godot'a giriş"]);
    expect(early.staff.map((s) => s.fullName)).toEqual(["Ece Hoca"]);
    expect((await getArchivedEvent(db, "arsiv-bilgi", new Date("2030-07-01"))).event.theme).toBe("Yankı");
  });
});
