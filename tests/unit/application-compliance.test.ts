import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { applications, auditLogs, events, participantSkills, users } from "@/server/db/schema";
import { ConflictError, ValidationError } from "@/server/errors";
import { applyShortlist, decide } from "@/server/services/admission";
import { getApplicationStatus, setStudentVerified, submitApplication, updateApplication } from "@/server/services/application";
import { formatGpa, parseFaculties } from "@/server/services/application.schema";
import { loadActor } from "@/server/services/auth";
import { updateEventInfo } from "@/server/services/event-admin";
import { updateEventSettings } from "@/server/services/event-settings";
import { buildShortlist, listCandidates, saveReview } from "@/server/services/review";
import { memoryStore } from "@/server/storage";
import { applicationForm, freshDb, insertApplication, makeUser, pdfBytes } from "../helpers";

/** Ödev metni madde 02, 03, 04 ve 10'daki başvuru kuralları (FEAT-23). */
describe("başvuru ödev uyumu: AGNO, kategori, doğrulama, güncelleme, gerekçe, kategori kontenjanı", () => {
  let db: Db; let ev: string; let org: Actor;
  const store = memoryStore();
  let n = 0;
  const transcript = { name: "t.pdf", bytes: pdfBytes() };
  const submit = (o: Record<string, unknown> = {}) =>
    submitApplication(db, applicationForm(ev, { studentNo: `20231${String(++n).padStart(4, "0")}`, email: `uyum${n}@ogr.balikesir.edu.tr`, ...o }), { store, transcript });
  const fieldsOf = (p: Promise<unknown>) => p.then(() => ({}), (e: unknown) => (e as ValidationError).fields);
  const row = async (id: string) => (await db.select().from(applications).where(eq(applications.id, id)))[0]!;

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select().from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    org = await loadActor(db, (await makeUser(db, "uyum.org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
  });

  it("AGNO zorunlu, 0–4 arası, iki ondalık; virgül kabul edilir ve yüzde bir olarak saklanır", async () => {
    expect(await fieldsOf(submit({ gpa: "" }))).toHaveProperty("gpa");
    expect(await fieldsOf(submit({ gpa: "4,5" }))).toHaveProperty("gpa");
    expect(await fieldsOf(submit({ gpa: "3,255" }))).toHaveProperty("gpa");
    expect(await fieldsOf(submit({ gpa: "abc" }))).toHaveProperty("gpa");
    const ok = await submit({ gpa: "3,25" });
    expect((await row(ok.id)).gpaCenti).toBe(325);
    expect(formatGpa(325)).toBe("3,25");
  });

  it("kategori zorunlu; deneyim, teknolojiler, portfolyo ve motivasyon isteğe bağlı", async () => {
    expect(await fieldsOf(submit({ category: undefined }))).toHaveProperty("category");
    expect(await fieldsOf(submit({ category: "artist" }))).toHaveProperty("category");
    expect(await fieldsOf(submit({ portfolioUrl: "javascript:alert(1)" }))).toHaveProperty("portfolioUrl");
    const ok = await submit({ category: "designer", motivation: "", experience: "İki jam'e katıldım.", technologies: "Aseprite, Figma", portfolioUrl: "https://itch.io/profile/x" });
    const r = await row(ok.id);
    expect(r).toMatchObject({ category: "designer", motivation: null, experience: "İki jam'e katıldım.", technologies: "Aseprite, Figma", portfolioUrl: "https://itch.io/profile/x" });
  });

  it("fakülte ve bölüm ayardaki listeden olmalı", async () => {
    expect(await fieldsOf(submit({ faculty: "Uydurma Fakültesi" }))).toHaveProperty("faculty");
    expect(await fieldsOf(submit({ department: "Uydurma Bölüm" }))).toHaveProperty("department");
    expect(parseFaculties("A: x, y\nB")).toEqual([{ name: "A", departments: ["x", "y"] }, { name: "B", departments: [] }]);
  });

  it("e-posta doğrulanmadan ve öğrencilik onaylanmadan kabul yok; takip bağlantısı e-postayı doğrular", async () => {
    const a = await submit();
    expect((await row(a.id)).emailVerifiedAt).toBeNull();
    await expect(decide(db, org, a.id, "accept", undefined, "Güçlü portfolyo")).rejects.toThrow(/e-posta/);
    await getApplicationStatus(db, a.trackingToken);
    expect((await row(a.id)).emailVerifiedAt).not.toBeNull();
    await expect(decide(db, org, a.id, "accept", undefined, "Güçlü portfolyo")).rejects.toThrow(/Öğrencilik/);
    await setStudentVerified(db, org, a.id, { verified: true });
    await decide(db, org, a.id, "accept", undefined, "Güçlü portfolyo");
    expect((await row(a.id)).status).toBe("accepted");
    const log = await db.select().from(auditLogs).where(and(eq(auditLogs.entityId, a.id), eq(auditLogs.action, "application.manual_decision")));
    expect(log[0]!.data).toEqual({ decision: "accept", reason: "Güçlü portfolyo" });
  });

  it("manuel kararda gerekçe zorunlu", async () => {
    const a = await insertApplication(db, ev);
    await expect(decide(db, org, a.id, "reject")).rejects.toBeInstanceOf(ValidationError);
    await expect(decide(db, org, a.id, "reject", undefined, "ok")).rejects.toBeInstanceOf(ValidationError);
  });

  it("kabulde başvuru kategorisi takım becerisine yazılır (ödev 10)", async () => {
    const a = await insertApplication(db, ev, { category: "designer", email: "tasarimci.kabul@ogr.balikesir.edu.tr" });
    await decide(db, org, a.id, "accept", undefined, "Tasarımcı ihtiyacı");
    const [u] = await db.select().from(users).where(eq(users.email, "tasarimci.kabul@ogr.balikesir.edu.tr"));
    const [skill] = await db.select().from(participantSkills).where(and(eq(participantSkills.eventId, ev), eq(participantSkills.userId, u!.id)));
    expect(skill!.skill).toBe("designer");
  });

  it("süre içinde güncelleme: alanlar değişir, AGNO ya da transkript değişince öğrencilik onayı düşer; kapanınca reddedilir", async () => {
    const a = await submit({ gpa: "2,50" });
    await getApplicationStatus(db, a.trackingToken);
    await setStudentVerified(db, org, a.id, { verified: true });
    const base = { fullName: "Deneme Öğrenci", phone: "+90 555 000 0000", faculty: "Mühendislik Fakültesi", department: "Bilgisayar Mühendisliği", classYear: 3, category: "programmer" as const, extra: { laptop: "Evet" } };
    await updateApplication(db, a.trackingToken, { ...base, gpa: "2,50", technologies: "Godot" }, { store });
    expect(await row(a.id)).toMatchObject({ classYear: 3, technologies: "Godot", gpaCenti: 250 });
    expect((await row(a.id)).studentVerifiedAt).not.toBeNull();
    const res = await updateApplication(db, a.trackingToken, { ...base, gpa: "3,10" }, { store });
    expect(res.reverify).toBe(true);
    expect((await row(a.id)).studentVerifiedAt).toBeNull();
    expect((await row(a.id)).studentNo).toMatch(/^20231/);
    await expect(updateApplication(db, a.trackingToken, { ...base, gpa: "3,10" }, { store, now: new Date("2099-01-01") })).rejects.toBeInstanceOf(ConflictError);
    await expect(updateApplication(db, "yanlis", { ...base, gpa: "3,10" }, { store })).rejects.toThrow(/bulunamadı/);
  });

  it("aday listesi AGNO ve kategoriye göre süzülür, AGNO'ya göre sıralanır; AGNO katkısı ayardan bonusa eklenir", async () => {
    const hi = await insertApplication(db, ev, { gpaCenti: 380, category: "designer" });
    await insertApplication(db, ev, { gpaCenti: 210, category: "designer" });
    const des = await listCandidates(db, org, ev, { category: "designer", minGpaCenti: 300, sort: "gpa" });
    expect(des.every((c) => c.category === "designer" && c.gpaCenti! >= 300)).toBe(true);
    expect(des[0]!.id).toBe(hi.id);
    const settings = { priorityClassYears: [2, 3], classYearBonus: 10, previousRejectBonus: 5, waitlistSize: 10, confirmationDays: 3, gpaBonus: 20 };
    await updateEventSettings(db, org, ev, "selection", settings);
    const c = (await listCandidates(db, org, ev)).find((x) => x.id === hi.id)!;
    expect(c.gpaPoints).toBe(19); // 3,80 / 4 × 20
    await updateEventSettings(db, org, ev, "selection", { ...settings, gpaBonus: 0 });
  });

  it("kategori kontenjanı: toplamla tutarlı olmalı; kısa liste ve kabul kategori başına sınırlanır", async () => {
    const info = { name: "DINO JAM 2027", slug: "dino-jam-2027", year: 2027, quota: 30, applicationOpensAt: new Date("2026-01-01"), applicationClosesAt: new Date("2098-01-01"), jamStartsAt: null, jamEndsAt: null, themeRevealAt: null };
    await expect(updateEventInfo(db, org, ev, { ...info, programmerQuota: 10, designerQuota: null })).rejects.toBeInstanceOf(ValidationError);
    await expect(updateEventInfo(db, org, ev, { ...info, programmerQuota: 10, designerQuota: 10 })).rejects.toBeInstanceOf(ValidationError);
    // Bu testte yeni bir etkinlik kullan: önceki testlerin kabulleri sayımı bozmasın.
    const [e2] = await db.insert(events).values({ slug: "kontenjan-test", name: "Kontenjan", year: 2030, status: "published", quota: 3, programmerQuota: 2, designerQuota: 1 }).returning();
    const o2 = await loadActor(db, (await makeUser(db, "kont.org@balikesir.edu.tr", [{ role: "organizer", eventId: e2!.id }])).id);
    const mk = async (category: "programmer" | "designer", s: number) => {
      const a = await insertApplication(db, e2!.id, { category });
      await saveReview(db, o2, a.id, { scores: { "Motivasyon": s, "Deneyim ve portfolyo": s, "Akademik durum": s } });
      return a;
    };
    const d1 = await mk("designer", 10); const d2 = await mk("designer", 9);
    const p1 = await mk("programmer", 8); const p2 = await mk("programmer", 7); await mk("programmer", 6);
    const unverified = await insertApplication(db, e2!.id, { category: "programmer", studentVerifiedAt: null });
    await saveReview(db, o2, unverified.id, { scores: { "Motivasyon": 10, "Deneyim ve portfolyo": 10, "Akademik durum": 10 } });
    const list = await buildShortlist(db, o2, e2!.id);
    expect(list.primary.map((c) => c.id).sort()).toEqual([d1.id, p1.id, p2.id].sort());
    expect(list.waitlist[0]!.id).toBe(d2.id);
    expect(list.unverified).toBe(1);
    await expect(decide(db, o2, d2.id, "accept", undefined, "Kontenjan dışı deneme")).resolves.toBeTruthy();
    await expect(decide(db, o2, d1.id, "accept", undefined, "İkinci tasarımcı")).rejects.toThrow(/Tasarımcı kontenjanı dolu/);
    const r = await applyShortlist(db, o2, e2!.id);
    expect(r.accepted).toBe(2); // iki programcı; tasarımcı yeri d2 ile doldu
    expect((await row(unverified.id)).status).toBe("under_review"); // doğrulanmadığı için karar verilmedi
  });
});
