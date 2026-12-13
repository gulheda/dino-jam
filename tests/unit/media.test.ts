import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { auditLogs, events, mediaItems } from "@/server/db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import {
  addComment, AUTO_HIDE_REPORTS, deleteMedia, liveWall, mediaDetail, mediaWall, MEDIA_DAILY_LIMIT, moderateMedia, moderationQueue,
  readMediaFile, reportMedia, setCommentHidden, toggleLike, uploadMedia, wallEvent,
} from "@/server/services/media";
import { memoryStore } from "@/server/storage";
import { freshDb, makeUser } from "../helpers";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 9, 0x74, 0x45, 0x58, 0x74, ...[..."Author\0Ad"].map((c) => c.charCodeAt(0)), 0, 0, 0, 0,
  0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0, 0, 0, 0]);

describe("medya ve sosyal (FR-15.1, SCR-17)", () => {
  let db: Db; let ev: string; let draft: string; const store = memoryStore();
  let org: Actor; let p1: Actor; let p2: Actor; let outsider: Actor; let others: Actor[];

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    draft = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2026")))[0]!.id;
    org = await loadActor(db, (await makeUser(db, "md-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    p1 = await loadActor(db, (await makeUser(db, "md-p1@ogr.balikesir.edu.tr", [{ role: "participant", eventId: ev }])).id);
    p2 = await loadActor(db, (await makeUser(db, "md-p2@ogr.balikesir.edu.tr", [{ role: "participant", eventId: ev }])).id);
    outsider = await loadActor(db, (await makeUser(db, "md-dis@ogr.balikesir.edu.tr", [{ role: "applicant", eventId: ev }])).id);
    others = [];
    for (let i = 0; i < AUTO_HIDE_REPORTS; i++) others.push(await loadActor(db, (await makeUser(db, `md-r${i}@ogr.balikesir.edu.tr`, [{ role: "participant", eventId: ev }])).id));
  });

  it("yalnızca etkinlik üyesi, yayındaki etkinliğe, geçerli dosyayla paylaşır", async () => {
    await expect(uploadMedia(db, outsider, ev, {}, PNG, store)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(uploadMedia(db, p1, draft, {}, PNG, store)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(uploadMedia(db, p1, ev, {}, new TextEncoder().encode("<svg/>"), store)).rejects.toBeInstanceOf(ValidationError);
    await expect(uploadMedia(db, p1, ev, { tags: "#a" }, PNG, store)).rejects.toBeInstanceOf(ValidationError);
    const m = await uploadMedia(db, p1, ev, { caption: "İlk gün", album: "Açılış", tags: "#jam #Ekip-Ruhu" }, PNG, store);
    expect(m.status).toBe("pending");
    const stored = (await readMediaFile(db, p1, m.id, store)).bytes;
    expect(Buffer.from(stored).toString("latin1")).not.toContain("Author");
  });

  it("bekleyen içerik duvarda yalnızca yükleyene görünür; dosyası başkasına 404", async () => {
    const m = await uploadMedia(db, p1, ev, { caption: "bekleyen" }, PNG, store);
    expect((await mediaWall(db, null, ev)).items.some((i) => i.id === m.id)).toBe(false);
    expect((await mediaWall(db, p2, ev)).items.some((i) => i.id === m.id)).toBe(false);
    const mine = (await mediaWall(db, p1, ev)).items.find((i) => i.id === m.id)!;
    expect(mine).toMatchObject({ status: "pending", mine: true });
    await expect(readMediaFile(db, null, m.id, store)).rejects.toBeInstanceOf(NotFoundError);
    await expect(readMediaFile(db, p2, m.id, store)).rejects.toBeInstanceOf(NotFoundError);
    expect((await readMediaFile(db, org, m.id, store)).public).toBe(false);
  });

  it("organizatör onaylar → herkese açık; organizatörün paylaşımı doğrudan onaylı; duvarda kişi bilgisi yok", async () => {
    await expect(moderateMedia(db, p2, (await mediaWall(db, p1, ev)).items[0]!.id, { decision: "approve" })).rejects.toBeInstanceOf(ForbiddenError);
    const q = await moderationQueue(db, org, ev);
    expect(q.pending.length).toBe(2);
    expect(q.pending[0]!.uploader).toMatch(/^\S+( \S+)* \p{Lu}\.$|^\S+$/u);
    await expect(moderateMedia(db, org, q.pending[0]!.id, { decision: "reject" })).rejects.toBeInstanceOf(ValidationError);
    for (const it of q.pending) await moderateMedia(db, org, it.id, { decision: "approve" });
    const own = await uploadMedia(db, org, ev, { caption: "Sahne", album: "Açılış" }, PNG, store);
    expect(own.status).toBe("approved");

    const wall = await mediaWall(db, null, ev);
    expect(wall.items.length).toBe(3);
    expect(wall.albums).toEqual(["Açılış"]);
    expect(wall.tags).toEqual(expect.arrayContaining(["jam", "ekip-ruhu"]));
    expect(JSON.stringify(wall)).not.toMatch(/md-p1|userId|fullName/);
    expect((await mediaWall(db, null, ev, { tag: "jam" })).items.length).toBe(1);
    expect((await mediaWall(db, null, ev, { album: "Açılış" })).items.length).toBe(2);
    expect((await readMediaFile(db, null, own.id, store)).public).toBe(true);
    expect((await liveWall(db, ev)).length).toBe(3);
    expect(await db.select().from(auditLogs).where(eq(auditLogs.action, "media.moderated"))).toHaveLength(2);
  });

  it("beğeni aç/kapa, yorum yalnızca üyelere; adlar kısaltılır; yorum gizlenebilir", async () => {
    const id = (await mediaWall(db, null, ev, { tag: "jam" })).items[0]!.id;
    await expect(toggleLike(db, outsider, id)).rejects.toBeInstanceOf(ForbiddenError);
    expect((await toggleLike(db, p2, id)).liked).toBe(true);
    expect((await toggleLike(db, p1, id)).liked).toBe(true);
    expect((await toggleLike(db, p1, id)).liked).toBe(false);
    expect((await mediaWall(db, p2, ev, { tag: "jam" })).items[0]).toMatchObject({ likes: 1, liked: true });

    await expect(addComment(db, p2, id, { body: "" })).rejects.toBeInstanceOf(ValidationError);
    const c = await addComment(db, p2, id, { body: "Harika kare!" });
    const d = await mediaDetail(db, p1, id);
    expect(d.comments).toHaveLength(1);
    expect(d.comments[0]!.author).not.toContain("@");
    expect((await mediaDetail(db, null, id)).comments).toHaveLength(0);
    await expect(setCommentHidden(db, p1, c.id, true)).rejects.toBeInstanceOf(ForbiddenError);
    await setCommentHidden(db, org, c.id, true);
    expect((await mediaDetail(db, p1, id)).comments).toHaveLength(0);
    expect((await mediaDetail(db, org, id)).comments[0]!.hidden).toBe(true);
  });

  it(`${AUTO_HIDE_REPORTS} farklı şikâyet içeriği gizler, kuyruğa düşer; moderatör geri açar`, async () => {
    const id = (await mediaWall(db, null, ev, { tag: "jam" })).items[0]!.id;
    await expect(reportMedia(db, p1, id, { reason: "kendi" })).rejects.toBeInstanceOf(ConflictError);
    await expect(reportMedia(db, others[0]!, id, { reason: "x" })).rejects.toBeInstanceOf(ValidationError);
    for (let i = 0; i < AUTO_HIDE_REPORTS - 1; i++) expect((await reportMedia(db, others[i]!, id, { reason: "Uygunsuz" })).hidden).toBe(false);
    await expect(reportMedia(db, others[0]!, id, { reason: "Uygunsuz" })).rejects.toBeInstanceOf(ConflictError);
    expect((await reportMedia(db, others[AUTO_HIDE_REPORTS - 1]!, id, { reason: "Uygunsuz" })).hidden).toBe(true);

    await expect(readMediaFile(db, null, id, store)).rejects.toBeInstanceOf(NotFoundError);
    await expect(mediaDetail(db, p1, id)).rejects.toBeInstanceOf(NotFoundError); // gizlenen yükleyene de görünmez
    const q = await moderationQueue(db, org, ev);
    expect(q.flagged.map((f) => f.id)).toEqual([id]);
    expect(q.flagged[0]!.reports).toBe(AUTO_HIDE_REPORTS);

    await moderateMedia(db, org, id, { decision: "approve" });
    expect((await moderationQueue(db, org, ev)).flagged).toHaveLength(0);
    expect((await readMediaFile(db, null, id, store)).public).toBe(true);
  });

  it("yükleyen kendi paylaşımını siler; günlük sınır; taslak etkinlik duvarı yok", async () => {
    const m = await uploadMedia(db, p2, ev, {}, PNG, store);
    await expect(deleteMedia(db, p1, m.id, store)).rejects.toBeInstanceOf(NotFoundError);
    await deleteMedia(db, p2, m.id, store);
    expect(await db.select().from(mediaItems).where(eq(mediaItems.id, m.id))).toHaveLength(0);

    const later = new Date(Date.now() + 1000);
    for (let i = 0; i < MEDIA_DAILY_LIMIT; i++) await uploadMedia(db, p2, ev, {}, PNG, store, later);
    await expect(uploadMedia(db, p2, ev, {}, PNG, store, later)).rejects.toBeInstanceOf(ConflictError);

    await expect(wallEvent(db, null, "dino-jam-2026")).rejects.toBeInstanceOf(NotFoundError);
    expect((await wallEvent(db, null)).slug).toBe("dino-jam-2027");
    expect((await wallEvent(db, org, "dino-jam-2027")).id).toBe(ev);
  });
});
