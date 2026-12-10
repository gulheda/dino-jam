import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { auditLogs, emailOutbox, events, sessionInstructors, workLogs } from "@/server/db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import { syncWorkLogs } from "@/server/services/payouts";
import {
  addMaterial, answerQuestion, askQuestion, cancelSession, deleteMaterial, getSessionDetail, listSchedule, planSession, rateSession, readMaterial, updateSession,
} from "@/server/services/training";
import { memoryStore } from "@/server/storage";
import { freshDb, makeUser, pdfBytes } from "../helpers";

const T0 = new Date("2027-02-10T09:00:00Z");
const plan = (over: Record<string, unknown> = {}) => ({
  title: "Unity'ye giriş", description: "Sahne, prefab ve fizik.", startsAt: "2027-02-10T09:00:00Z", endsAt: "2027-02-10T12:00:00Z", location: "Mühendislik B-201", instructorIds: [] as string[], ...over,
});

describe("eğitim kampı (FR-06.1, FR-06.2)", () => {
  let db: Db; let ev: string; let org: Actor; let egt: Actor; let yrd: Actor; let other: Actor; let p1: Actor; let p2: Actor; let outsider: Actor; let sid: string;
  const store = memoryStore();

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    const u = async (e: string, role?: "organizer" | "instructor" | "assistant_instructor" | "participant") => loadActor(db, (await makeUser(db, e, role ? [{ role, eventId: ev }] : [])).id);
    org = await u("e-org@balikesir.edu.tr", "organizer");
    egt = await u("e-egt@balikesir.edu.tr", "instructor");
    yrd = await u("e-yrd@balikesir.edu.tr", "assistant_instructor");
    other = await u("e-egt2@balikesir.edu.tr", "instructor");
    p1 = await u("e-p1@ogr.balikesir.edu.tr", "participant");
    p2 = await u("e-p2@ogr.balikesir.edu.tr", "participant");
    outsider = await u("e-dis@ogr.balikesir.edu.tr");
  });

  it("planlama: yalnızca organizatör; eğitmenler etkinlikte eğitmen olmalı; baş eğitmen ilk sıradaki", async () => {
    await expect(planSession(db, egt, ev, plan())).rejects.toBeInstanceOf(ForbiddenError);
    await expect(planSession(db, org, ev, plan({ instructorIds: [p1.userId] }))).rejects.toBeInstanceOf(ValidationError);
    await expect(planSession(db, org, ev, plan({ endsAt: "2027-02-10T08:00:00Z" }))).rejects.toBeInstanceOf(ValidationError);
    const s = await planSession(db, org, ev, plan({ instructorIds: [egt.userId, yrd.userId] }), T0);
    sid = s.id;
    expect(s.instructorId).toBe(egt.userId);
    expect((await db.select().from(sessionInstructors).where(eq(sessionInstructors.sessionId, sid))).map((r) => r.userId).sort()).toEqual([egt.userId, yrd.userId].sort());
  });

  it("değişiklik: saat ve yer değişince katılımcılara ve eğitmenlere bildirim kuyruğa alınır; açıklama değişikliği sessiz", async () => {
    const before = (await db.select().from(emailOutbox)).length;
    let r = await updateSession(db, org, sid, plan({ description: "Yalnızca açıklama.", instructorIds: [egt.userId, yrd.userId] }), T0);
    expect(r.notified).toBe(0);
    r = await updateSession(db, org, sid, plan({ startsAt: "2027-02-10T10:00:00Z", endsAt: "2027-02-10T13:00:00Z", location: "Konferans salonu", instructorIds: [egt.userId, yrd.userId] }), T0);
    expect(r.notified).toBe(4); // 2 katılımcı + 2 eğitmen
    const mails = (await db.select().from(emailOutbox)).slice(before);
    expect(mails.every((m) => m.template === "session_changed")).toBe(true);
    expect(mails[0]!.payload).toMatchObject({ title: "Unity'ye giriş", location: "Konferans salonu" });
    const [log] = await db.select().from(auditLogs).where(eq(auditLogs.action, "training.session_updated")).orderBy(auditLogs.createdAt);
    expect(log!.data).toMatchObject({ fields: ["description"] });
    await expect(updateSession(db, egt, sid, plan(), T0)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("takvim: katılımcı, eğitmen ve organizatör görür; dışarıdan biri göremez", async () => {
    const list = await listSchedule(db, p1, ev, T0);
    expect(list[0]).toMatchObject({ title: "Unity'ye giriş", state: "upcoming", instructors: expect.arrayContaining([expect.objectContaining({ userId: yrd.userId })]) });
    expect((await listSchedule(db, yrd, ev, T0))[0]!.isMine).toBe(true);
    await expect(listSchedule(db, outsider, ev, T0)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getSessionDetail(db, outsider, sid, T0)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("materyal: yalnızca oturumun eğitmeni; tür imzası ve boyut denetlenir; indirme yetkili kişiye", async () => {
    await expect(addMaterial(db, p1, sid, { title: "Notlar" }, { name: "n.pdf", bytes: pdfBytes() }, store)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(addMaterial(db, other, sid, { title: "Notlar" }, { name: "n.pdf", bytes: pdfBytes() }, store)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(addMaterial(db, egt, sid, { title: "Sahte" }, { name: "x.pdf", bytes: new TextEncoder().encode("<script>") }, store)).rejects.toBeInstanceOf(ValidationError);
    const jsPdf = new TextEncoder().encode("%PDF-1.7\n1 0 obj << /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >> endobj\n%%EOF\n");
    await expect(addMaterial(db, egt, sid, { title: "Betikli" }, { name: "b.pdf", bytes: jsPdf }, store)).rejects.toBeInstanceOf(ValidationError);
    await expect(addMaterial(db, egt, sid, { title: "Program" }, { name: "x.exe", bytes: new Uint8Array([0x4d, 0x5a]) }, store)).rejects.toBeInstanceOf(ValidationError);
    await expect(addMaterial(db, egt, sid, { title: "Link", url: "javascript:alert(1)" }, undefined, store)).rejects.toBeInstanceOf(ValidationError);
    const m = await addMaterial(db, yrd, sid, { title: "Slaytlar" }, { name: "slayt.pdf", bytes: pdfBytes() }, store);
    await addMaterial(db, egt, sid, { title: "Örnek proje", url: "https://github.com/ornek/unity-giris" }, undefined, store);
    const file = await readMaterial(db, p2, m.id, store);
    expect(file).toMatchObject({ contentType: "application/pdf", filename: "Slaytlar.pdf" });
    await expect(readMaterial(db, outsider, m.id, store)).rejects.toBeInstanceOf(NotFoundError);
    const d = await getSessionDetail(db, p1, sid, T0);
    expect(d.materials.map((x) => x.kind)).toEqual(["file", "link"]);
    expect(d.canManage).toBe(false);
    await expect(deleteMaterial(db, p1, m.id, store)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("soru-cevap: katılımcı sorar, oturumun eğitmeni yanıtlar", async () => {
    await expect(askQuestion(db, egt, sid, { body: "Eğitmen soramaz mı?" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(askQuestion(db, p1, sid, { body: "?" })).rejects.toBeInstanceOf(ValidationError);
    const q = await askQuestion(db, p1, sid, { body: "Fizik ayarları 2D'de de geçerli mi?" });
    await expect(answerQuestion(db, p2, q.id, { answer: "Bilmem" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(answerQuestion(db, other, q.id, { answer: "Bilmem" })).rejects.toBeInstanceOf(ForbiddenError);
    await answerQuestion(db, yrd, q.id, { answer: "Hayır, Rigidbody2D ayrı ayarlanır." });
    const d = await getSessionDetail(db, p2, sid, T0);
    expect(d.questions[0]).toMatchObject({ body: "Fizik ayarları 2D'de de geçerli mi?", answer: "Hayır, Rigidbody2D ayrı ayarlanır.", askedBy: "e-p1" });
  });

  it("değerlendirme: oturum başlamadan kapalı; kişi başı tek (güncellenir); eğitmen isimsiz özet görür", async () => {
    const during = new Date("2027-02-10T11:00:00Z");
    await expect(rateSession(db, p1, sid, { rating: 5, comment: "" }, T0)).rejects.toBeInstanceOf(ConflictError);
    await expect(rateSession(db, p1, sid, { rating: 6, comment: "" }, during)).rejects.toBeInstanceOf(ValidationError);
    await expect(rateSession(db, egt, sid, { rating: 5, comment: "" }, during)).rejects.toBeInstanceOf(ForbiddenError);
    await rateSession(db, p1, sid, { rating: 2, comment: "" }, during);
    await rateSession(db, p1, sid, { rating: "4", comment: "Çok faydalıydı." }, during);
    await rateSession(db, p2, sid, { rating: 5, comment: "Tempo iyiydi." }, during);
    const staff = await getSessionDetail(db, egt, sid, during);
    expect(staff.feedback).toEqual({ average: 4.5, count: 2, comments: ["Çok faydalıydı.", "Tempo iyiydi."] });
    expect(JSON.stringify(staff.feedback)).not.toContain(p1.userId);
    const mine = await getSessionDetail(db, p1, sid, during);
    expect(mine.myRating).toMatchObject({ rating: 4 });
    expect(mine.feedback).toBeNull();
    expect((await listSchedule(db, p1, ev, during))[0]).toMatchObject({ state: "now", myRating: 4 });
  });

  it("hakediş: oturumun tüm eğitmenlerine süre kaydı açılır", async () => {
    await syncWorkLogs(db, ev, new Date("2027-02-11T00:00:00Z"));
    const logs = await db.select().from(workLogs).where(eq(workLogs.sessionId, sid));
    expect(logs.map((l) => [l.userId, l.role]).sort()).toEqual([[egt.userId, "instructor"], [yrd.userId, "assistant_instructor"]].sort());
  });

  it("iptal: gerekçe ister; süre/yoklama kaydı varsa 409; yoksa siler ve bildirir", async () => {
    await expect(cancelSession(db, org, sid, "Hava durumu nedeniyle", T0)).rejects.toBeInstanceOf(ConflictError);
    const s2 = await planSession(db, org, ev, plan({ title: "Godot atölyesi", instructorIds: [other.userId] }), T0);
    await expect(cancelSession(db, org, s2.id, "", T0)).rejects.toBeInstanceOf(ValidationError);
    const r = await cancelSession(db, org, s2.id, "Eğitmen rahatsızlandı.", T0);
    expect(r.notified).toBe(3);
    const last = (await db.select().from(emailOutbox)).at(-1)!;
    expect(last).toMatchObject({ template: "session_cancelled" });
    expect(last.payload).toMatchObject({ title: "Godot atölyesi", reason: "Eğitmen rahatsızlandı." });
  });
});
