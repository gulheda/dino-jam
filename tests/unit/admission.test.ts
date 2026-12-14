import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import { tokenHash } from "@/server/auth/tokens";
import type { Db } from "@/server/db/client";
import { applications, auditLogs, emailOutbox, eventRoleAssignments, events, oneTimeTokens, users } from "@/server/db/schema";
import { ConflictError, ForbiddenError } from "@/server/errors";
import { applyShortlist, decide, expireInvitations, listAdmissions, respondToInvitation } from "@/server/services/admission";
import { loadActor } from "@/server/services/auth";
import { getApplicationStatus } from "@/server/services/application";
import { saveReview } from "@/server/services/review";
import { freshDb, insertApplication, makeUser } from "../helpers";

let seq = 0;
const tracked = async (db: Db, ev: string, o: Partial<typeof applications.$inferInsert> = {}) => {
  const k = `takip-${++seq}-${Math.random()}`;
  const app = await insertApplication(db, ev, { trackingTokenHash: tokenHash(k), ...o });
  return { ...app, k };
};
const statusOf = async (db: Db, id: string) => (await db.select().from(applications).where(eq(applications.id, id)))[0]!;

describe("kabul ve katılım onayı (FR-05)", () => {
  let db: Db; let ev: string; let org: Actor; let jury: Actor; let otherOrg: Actor; let firstK = "";
  const now = new Date("2027-01-15T09:00:00Z");
  const days = (d: number) => new Date(now.getTime() + d * 86400_000);

  beforeAll(async () => {
    db = await freshDb();
    const evs = await db.select().from(events);
    ev = evs.find((e) => e.slug === "dino-jam-2027")!.id;
    const ev26 = evs.find((e) => e.slug === "dino-jam-2026")!.id;
    await db.update(events).set({ quota: 2 }).where(eq(events.id, ev));
    org = await loadActor(db, (await makeUser(db, "ko@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    jury = await loadActor(db, (await makeUser(db, "kj@balikesir.edu.tr", [{ role: "jury", eventId: ev }])).id);
    otherOrg = await loadActor(db, (await makeUser(db, "kx@balikesir.edu.tr", [{ role: "organizer", eventId: ev26 }])).id);
  });

  it("kabul: hesap + katılımcı rolü + aktivasyon belirteci + e-posta, son onay tarihi; denetim kaydı", async () => {
    const a = await tracked(db, ev, { email: "yeni.aday@ogr.balikesir.edu.tr", fullName: "Yeni Aday" });
    firstK = a.k;
    await decide(db, org, a.id, "accept", now, "Test gerekçesi");
    const row = await statusOf(db, a.id);
    expect(row.status).toBe("accepted");
    expect(row.confirmDeadline!.getTime()).toBe(days(3).getTime()); // selection.confirmationDays = 3
    const [u] = await db.select().from(users).where(eq(users.id, row.userId!));
    expect(u).toMatchObject({ email: "yeni.aday@ogr.balikesir.edu.tr", mustChangePassword: true, passwordHash: null });
    expect(await db.select().from(eventRoleAssignments).where(and(eq(eventRoleAssignments.userId, u!.id), eq(eventRoleAssignments.role, "participant"), eq(eventRoleAssignments.eventId, ev)))).toHaveLength(1);
    expect(await db.select().from(oneTimeTokens).where(eq(oneTimeTokens.userId, u!.id))).toHaveLength(1);
    const [m] = await db.select().from(emailOutbox).where(and(eq(emailOutbox.applicationId, a.id), eq(emailOutbox.template, "application_accepted")));
    expect(m!.payload.activation).toMatch(/^\/aktivasyon\?t=/);
    expect(m!.payload.deadline).toBeTruthy();
    expect(m!.eventId).toBe(ev);
    expect(await db.select().from(auditLogs).where(and(eq(auditLogs.action, "application.accepted"), eq(auditLogs.entityId, a.id)))).toHaveLength(1);
    await expect(decide(db, org, a.id, "accept", now, "Test gerekçesi")).rejects.toBeInstanceOf(ConflictError);
  });

  it("var olan, şifresi olan kullanıcıya yeni hesap ve aktivasyon üretilmez", async () => {
    const u = await makeUser(db, "eski@ogr.balikesir.edu.tr");
    const a = await tracked(db, ev, { email: "eski@ogr.balikesir.edu.tr" });
    await db.update(events).set({ quota: 10 }).where(eq(events.id, ev));
    await decide(db, org, a.id, "accept", now, "Test gerekçesi");
    expect((await statusOf(db, a.id)).userId).toBe(u.id);
    expect(await db.select().from(oneTimeTokens).where(eq(oneTimeTokens.userId, u.id))).toHaveLength(0);
    await db.update(events).set({ quota: 2 }).where(eq(events.id, ev));
  });

  it("yetki: jüri ve başka etkinliğin organizatörü karar veremez", async () => {
    const a = await tracked(db, ev);
    await expect(decide(db, jury, a.id, "reject", undefined, "Test gerekçesi")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(decide(db, otherOrg, a.id, "reject", undefined, "Test gerekçesi")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listAdmissions(db, jury, ev)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("yedek sırası artar; ret e-postası kuyruğa girer", async () => {
    const [w1, w2, r] = [await tracked(db, ev), await tracked(db, ev), await tracked(db, ev)];
    await decide(db, org, w1.id, "waitlist", now, "Test gerekçesi");
    await decide(db, org, w2.id, "waitlist", now, "Test gerekçesi");
    await decide(db, org, r.id, "reject", now, "Test gerekçesi");
    expect((await statusOf(db, w1.id)).waitlistRank).toBe(1);
    expect((await statusOf(db, w2.id)).waitlistRank).toBe(2);
    expect(await db.select().from(emailOutbox).where(and(eq(emailOutbox.applicationId, r.id), eq(emailOutbox.template, "application_rejected")))).toHaveLength(1);
    expect((await getApplicationStatus(db, w2.k))).toMatchObject({ status: "waitlisted", waitlistRank: 2 });
  });

  it("katılmıyorum → sıradaki yedek kabul edilir ve davet e-postası alır; ikinci yanıt 409", async () => {
    const before = await listAdmissions(db, org, ev);
    expect(before.counts).toMatchObject({ quota: 2, filled: 2, free: 0 });
    const firstWait = before.rows.find((r) => r.waitlistRank === 1)!;
    expect(await respondToInvitation(db, firstK, "no", days(1))).toMatchObject({ status: "declined" });
    const inv = await statusOf(db, firstWait.id);
    expect(inv).toMatchObject({ status: "accepted", waitlistRank: null });
    expect(await db.select().from(emailOutbox).where(and(eq(emailOutbox.applicationId, firstWait.id), eq(emailOutbox.template, "waitlist_invited")))).toHaveLength(1);
    await expect(respondToInvitation(db, firstK, "yes", days(1))).rejects.toBeInstanceOf(ConflictError);
    expect((await listAdmissions(db, org, ev)).counts).toMatchObject({ filled: 2, free: 0 });
  });

  it("evet: confirmed; süre dolunca yanıt 409", async () => {
    await db.update(events).set({ quota: 50 }).where(eq(events.id, ev));
    const [y, late] = [await tracked(db, ev), await tracked(db, ev)];
    await decide(db, org, y.id, "accept", now, "Test gerekçesi");
    await decide(db, org, late.id, "accept", now, "Test gerekçesi");
    expect(await respondToInvitation(db, y.k, "yes", days(2))).toMatchObject({ status: "confirmed" });
    await expect(respondToInvitation(db, late.k, "yes", days(4))).rejects.toBeInstanceOf(ConflictError);
    await expect(respondToInvitation(db, "yok", "yes", days(1))).rejects.toThrow();
  });

  it("süresi geçen davet düşer, yerine yedek davet edilir", async () => {
    await db.update(events).set({ quota: 1 }).where(eq(events.id, ev));
    const ev2 = (await db.select().from(events).where(eq(events.slug, "dino-jam-2026")))[0]!.id;
    await db.update(events).set({ quota: 1 }).where(eq(events.id, ev2));
    const org2 = await loadActor(db, (await makeUser(db, "k26@balikesir.edu.tr", [{ role: "organizer", eventId: ev2 }])).id);
    const [a, w] = [await tracked(db, ev2), await tracked(db, ev2)];
    await decide(db, org2, a.id, "accept", now, "Test gerekçesi");
    await decide(db, org2, w.id, "waitlist", now, "Test gerekçesi");
    expect(await expireInvitations(db, days(2))).toBe(0);
    expect(await expireInvitations(db, days(3.1))).toBeGreaterThanOrEqual(1); // diğer etkinliklerdeki süresi geçenler de düşer
    expect((await statusOf(db, a.id)).status).toBe("declined");
    const inv = await statusOf(db, w.id);
    expect(inv.status).toBe("accepted");
    expect(inv.confirmDeadline!.getTime()).toBe(days(6.1).getTime());
    expect(await db.select().from(auditLogs).where(and(eq(auditLogs.action, "application.expired"), eq(auditLogs.entityId, a.id)))).toHaveLength(1);
  });

  it("asil listeyi uygula: boş yer kadar asil kabul, yedekler sırayla; puansız adaylara dokunmaz", async () => {
    const ev25 = (await db.select().from(events).where(eq(events.slug, "dino-jam-2025")))[0]!;
    // arşivlenmiş etkinlik kilitli
    const o25 = await loadActor(db, (await makeUser(db, "k25@balikesir.edu.tr", [{ role: "organizer", eventId: ev25.id }])).id);
    await expect(applyShortlist(db, o25, ev25.id, now)).rejects.toBeInstanceOf(ConflictError);

    const fresh = await freshDb();
    const e = (await fresh.select().from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    await fresh.update(events).set({ quota: 2 }).where(eq(events.id, e));
    const o = await loadActor(fresh, (await makeUser(fresh, "s@balikesir.edu.tr", [{ role: "organizer", eventId: e }])).id);
    const apps = await Promise.all([1, 2, 3, 4].map(() => insertApplication(fresh, e)));
    const unscored = await insertApplication(fresh, e);
    for (const [i, a] of apps.entries()) {
      const v = 10 - i;
      await saveReview(fresh, o, a.id, { scores: { "Motivasyon": v, "Deneyim ve portfolyo": v, "Akademik durum": v } });
    }
    expect(await applyShortlist(fresh, o, e, now)).toEqual({ accepted: 2, waitlisted: 2 });
    const st = async (id: string) => (await fresh.select().from(applications).where(eq(applications.id, id)))[0]!;
    expect((await st(apps[0]!.id)).status).toBe("accepted");
    expect((await st(apps[1]!.id)).status).toBe("accepted");
    expect(await st(apps[2]!.id)).toMatchObject({ status: "waitlisted", waitlistRank: 1 });
    expect(await st(apps[3]!.id)).toMatchObject({ status: "waitlisted", waitlistRank: 2 });
    expect((await st(unscored.id)).status).toBe("submitted");
    // ikinci uygulama hiçbir şey yapmaz
    expect(await applyShortlist(fresh, o, e, now)).toEqual({ accepted: 0, waitlisted: 0 });
  });
});
