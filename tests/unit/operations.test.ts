import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { pixelScene } from "@/server/db/seed-media";
import { applications, auditLogs, events, files, gameMedia, mediaItems, teams, users } from "@/server/db/schema";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import { certificatePreviewPdf, issueCertificate, verifyCertificate } from "@/server/services/certificates";
import { getEventSettings, updateEventSettings } from "@/server/services/event-settings";
import { addGameMedia, saveGameInfo } from "@/server/services/games";
import { moderateMedia, uploadMedia } from "@/server/services/media";
import {
  addWorkspace, assignWorkspace, autoAssignWorkspaces, createStaffTask, deleteStaffTask, deleteWorkspace, myStaffTasks, operationsBoard,
  publicStoragePolicy, purgeExpiredData, setStaffTaskStatus, teamWorkspace,
} from "@/server/services/operations";
import { commitTeams, myTeam, setSkill } from "@/server/services/teams";
import { memoryStore } from "@/server/storage";
import { freshDb, makeUser } from "../helpers";

const MB = 1024 * 1024;
const png = (seed: number) => pixelScene({ sky: "#163A73", ground: "#3FAF4A", sun: "#F2C14E", building: "#B8683A", dinoX: 14, seed });

/** FEAT-27 · Ödev 16, 17, 24: belge şablonu, çalışma alanı ve ekip görevleri, depolama kotası ve saklama süresi. */
describe("operasyon, belge şablonu ve depolama", () => {
  let db: Db; let ev: string; let org: Actor; let ins: Actor; let jury: Actor; let p: Actor; let mates: Actor[]; let outsider: Actor;
  const store = memoryStore();
  const now = new Date("2027-03-21T10:00:00Z");

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    await db.update(events).set({ jamStartsAt: new Date("2027-03-20T10:00:00Z"), jamEndsAt: new Date("2027-03-22T10:00:00Z") }).where(eq(events.id, ev));
    org = await loadActor(db, (await makeUser(db, "op-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    ins = await loadActor(db, (await makeUser(db, "op-ins@balikesir.edu.tr", [{ role: "instructor", eventId: ev }])).id);
    jury = await loadActor(db, (await makeUser(db, "op-jury@balikesir.edu.tr", [{ role: "jury", eventId: ev }])).id);
    outsider = await loadActor(db, (await makeUser(db, "op-dis@ogr.balikesir.edu.tr", [])).id);
    mates = [];
    for (let i = 0; i < 6; i++) {
      const a = await loadActor(db, (await makeUser(db, `op-p${i}@ogr.balikesir.edu.tr`, [{ role: "participant", eventId: ev }])).id);
      await setSkill(db, a, ev, a.userId, i % 2 ? "developer" : "designer");
      mates.push(a);
    }
    await commitTeams(db, org, ev, 3);
    p = mates[0]!;
  });

  it("belge şablonu: bilinmeyen yer tutucu reddedilir, metin tanımlama anında belgeye yazılır, ön izleme yalnızca yöneticiye", async () => {
    const base = (await getEventSettings(db, ev)).certificates;
    await expect(updateEventSettings(db, org, ev, "certificates", { ...base, participationText: "{ad} katıldı." })).rejects.toBeInstanceOf(ValidationError);
    await updateEventSettings(db, org, ev, "certificates", { ...base, participationTitle: "Kamp Belgesi", participationText: "{etkinlik} kampını başarıyla tamamladı." });
    const { code } = await issueCertificate(db, org, ev, { userId: p.userId, kind: "participation" }, now);
    // Şablon sonradan değişse de verilmiş belge değişmez.
    await updateEventSettings(db, org, ev, "certificates", { ...base, participationTitle: "Başka Başlık", participationText: "Başka metin." });
    const v = await verifyCertificate(db, code);
    expect(v.status).toBe("valid");
    if (v.status !== "valid") return;
    expect(v.certificate.title).toBe("Kamp Belgesi");
    expect(v.certificate.body).toMatch(/kampını başarıyla tamamladı\.$/);
    expect(v.certificate.body).not.toContain("{etkinlik}");
    const pdf = await certificatePreviewPdf(db, org, ev, "jury", "https://dino.test");
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
    await expect(certificatePreviewPdf(db, p, ev, "participation", "https://dino.test")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("çalışma alanı: kapasite dolunca atama reddedilir, otomatik yerleştirme boş yerlere dağıtır", async () => {
    await expect(addWorkspace(db, p, ev, { name: "Lab 1" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(addWorkspace(db, org, ev, { name: "L", capacity: "0" })).rejects.toBeInstanceOf(ValidationError);
    const lab = await addWorkspace(db, org, ev, { name: "Lab 1", capacity: "1", note: "Mühendislik, 2. kat" });
    await expect(addWorkspace(db, org, ev, { name: "Lab 1" })).rejects.toMatchObject({ fields: { name: expect.any(Array) } });
    const hall = await addWorkspace(db, org, ev, { name: "Salon", capacity: "1" });
    await db.insert(teams).values({ eventId: ev, name: "Yedek Ekip", position: 99 });
    const ts = await db.select({ id: teams.id }).from(teams).where(eq(teams.eventId, ev)).orderBy(teams.position);
    expect(ts).toHaveLength(3);
    await assignWorkspace(db, org, ev, ts[0]!.id, lab.id);
    await expect(assignWorkspace(db, org, ev, ts[1]!.id, lab.id)).rejects.toThrow(/Lab 1 dolu/);
    const r = await autoAssignWorkspaces(db, org, ev);
    expect(r).toEqual({ placed: 1, left: 1 });
    const mine = await myTeam(db, p, ev);
    const w = await teamWorkspace(db, mine!.id);
    expect(w?.name).toMatch(/Lab 1|Salon/);
    await deleteWorkspace(db, org, ev, hall.id);
    const after = await db.select({ ws: teams.workspaceId }).from(teams).where(eq(teams.eventId, ev));
    expect(after.filter((t) => t.ws === hall.id)).toHaveLength(0);
  });

  it("ekip görevi: yalnızca ekip üyesine atanır; durumu atanan ya da organizatör değiştirir", async () => {
    await expect(createStaffTask(db, org, ev, { title: "Kayıt masası", assigneeId: p.userId })).rejects.toMatchObject({ fields: { assigneeId: expect.any(Array) } });
    await expect(createStaffTask(db, ins, ev, { title: "Kayıt masası" })).rejects.toBeInstanceOf(ForbiddenError);
    const t = await createStaffTask(db, org, ev, { title: "Ses sistemi", note: "Salon mikrofonu", assigneeId: jury.userId, dueAt: "2027-03-20T09:00" });
    const [row] = (await operationsBoard(db, org, ev)).tasks.filter((x) => x.id === t.id);
    expect(row?.dueAt?.toISOString()).toBe("2027-03-20T06:00:00.000Z");
    await expect(setStaffTaskStatus(db, ins, t.id, { status: "done" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setStaffTaskStatus(db, jury, t.id, { status: "bitti" })).rejects.toBeInstanceOf(ValidationError);
    expect((await setStaffTaskStatus(db, jury, t.id, { status: "doing" })).status).toBe("doing");
    expect((await myStaffTasks(db, jury)).map((x) => x.title)).toEqual(["Ses sistemi"]);
    expect(await myStaffTasks(db, ins)).toEqual([]);
    const b = await operationsBoard(db, org, ev);
    expect(b.tasks.find((x) => x.id === t.id)?.status).toBe("doing");
    await expect(operationsBoard(db, jury, ev)).rejects.toBeInstanceOf(ForbiddenError);
    await deleteStaffTask(db, org, ev, t.id);
    await expect(setStaffTaskStatus(db, jury, t.id, { status: "done" })).rejects.toBeInstanceOf(NotFoundError);
  });

  it("depolama kotası: kişi başı medya ve takım başı oyun kotası aşılınca yükleme reddedilir", async () => {
    const base = (await getEventSettings(db, ev)).storage;
    await expect(updateEventSettings(db, org, ev, "storage", { ...base, mediaQuotaMb: "5" })).rejects.toBeInstanceOf(ValidationError);
    await updateEventSettings(db, org, ev, "storage", { ...base, mediaQuotaMb: "10", gameQuotaMb: "10" });
    const m = await uploadMedia(db, p, ev, { caption: "ilk" }, png(1), store);
    await db.update(mediaItems).set({ sizeBytes: 10 * MB }).where(eq(mediaItems.id, m.id));
    await expect(uploadMedia(db, p, ev, { caption: "ikinci" }, png(2), store)).rejects.toThrow(/Medya kotan/);
    await uploadMedia(db, mates[1]!, ev, { caption: "başkası" }, png(3), store); // kota kişi başı
    const team = (await myTeam(db, p, ev))!.id;
    await saveGameInfo(db, p, team, { title: "Kota Oyunu", description: "Kota sınamasında kullanılan oyun." }, now);
    await addGameMedia(db, p, team, { kind: "screenshot" }, png(4), store, now);
    await db.update(gameMedia).set({ sizeBytes: 10 * MB });
    await expect(addGameMedia(db, p, team, { kind: "screenshot" }, png(5), store, now)).rejects.toThrow(/depolama kotası/);
    expect((await publicStoragePolicy(db)).mediaQuotaMb).toBeGreaterThan(0);
  });

  it("saklama süresi: süresi dolan transkript ve reddedilen medya silinir; denetime yalnızca sayılar yazılır", async () => {
    const key = "transcripts/op-test-transcript-000000001";
    await store.put(key, new Uint8Array([1, 2, 3]));
    const [f] = await db.insert(files).values({ eventId: ev, purpose: "transcript", storageKey: key, contentType: "application/pdf", sizeBytes: 3, sha256: "x".repeat(64) }).returning({ id: files.id });
    const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, mates[2]!.userId));
    const [a] = await db.insert(applications).values({
      eventId: ev, userId: mates[2]!.userId, studentNo: "202700001", fullName: "Örnek Aday", email: u!.email, phone: "05000000000",
      faculty: "Mühendislik", department: "Bilgisayar", classYear: 2, transcriptFileId: f!.id,
    }).returning({ id: applications.id });
    const m = await uploadMedia(db, mates[3]!, ev, { caption: "uygunsuz" }, png(6), store);
    await moderateMedia(db, org, m.id, { decision: "reject", reason: "Konu dışı" }, now);

    // Süre dolmadan hiçbir şey silinmez.
    await purgeExpiredData(db, store, new Date("2027-03-25T10:00:00Z"));
    expect(await db.select().from(files).where(eq(files.id, f!.id))).toHaveLength(1);
    expect(await db.select().from(mediaItems).where(eq(mediaItems.id, m.id))).toHaveLength(1);

    const later = new Date("2028-04-01T10:00:00Z"); // jam sonu + 365 gün geçti; ret + 30 gün geçti
    const r = await purgeExpiredData(db, store, later);
    expect(r.transcripts).toBeGreaterThanOrEqual(1);
    expect(r.media).toBeGreaterThanOrEqual(1);
    expect((await db.select({ t: applications.transcriptFileId }).from(applications).where(eq(applications.id, a!.id)))[0]!.t).toBeNull();
    expect(await db.select().from(files).where(eq(files.id, f!.id))).toHaveLength(0);
    expect(await store.get(key)).toBeNull();
    expect(await db.select().from(mediaItems).where(eq(mediaItems.id, m.id))).toHaveLength(0);
    const logs = await db.select({ data: auditLogs.data }).from(auditLogs).where(and(eq(auditLogs.eventId, ev), eq(auditLogs.action, "retention.purged")));
    expect(logs).toHaveLength(1);
    expect(Object.keys(logs[0]!.data as object).sort()).toEqual(["media", "transcripts"]);
    expect(JSON.stringify(logs[0]!.data)).not.toContain("Örnek Aday");
    expect(await purgeExpiredData(db, store, later)).toEqual({ transcripts: 0, media: 0 });
    void outsider;
  });
});
