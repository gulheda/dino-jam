import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { pixelScene } from "@/server/db/seed-media";
import { auditLogs, events, teams } from "@/server/db/schema";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { getArchivedEvent } from "@/server/services/archive";
import { loadActor } from "@/server/services/auth";
import {
  archiveMedia, liveWall, mediaDetail, mediaWall, moderateMedia, moderationQueue, readMediaFile, setMediaVisibility, taggable, untagMe, uploadMedia,
} from "@/server/services/media";
import { memoryStore } from "@/server/storage";
import { freshDb, makeUser } from "../helpers";

const png = (seed: number) => pixelScene({ sky: "#163A73", ground: "#3FAF4A", sun: "#F2C14E", building: "#B8683A", dinoX: 14, seed });

/** FEAT-26 · Ödev 15: kişi/takım etiketleme ve herkese açık / etkinliğe özel görünürlük. */
describe("medya görünürlüğü ve kişi/takım etiketleri", () => {
  let db: Db; let ev: string; let other: string; const store = memoryStore();
  let org: Actor; let p1: Actor; let p2: Actor; let stranger: Actor; let otherMember: Actor;
  let teamA: string; let teamB: string; let foreignTeam: string;
  let eventOnly: string; let publicOne: string;

  beforeAll(async () => {
    db = await freshDb();
    const evs = await db.select({ id: events.id, slug: events.slug }).from(events);
    ev = evs.find((e) => e.slug === "dino-jam-2027")!.id;
    other = evs.find((e) => e.slug === "dino-jam-2025")!.id;
    org = await loadActor(db, (await makeUser(db, "mv-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    p1 = await loadActor(db, (await makeUser(db, "mv-p1@ogr.balikesir.edu.tr", [{ role: "participant", eventId: ev }])).id);
    p2 = await loadActor(db, (await makeUser(db, "mv-p2@ogr.balikesir.edu.tr", [{ role: "participant", eventId: ev }])).id);
    stranger = await loadActor(db, (await makeUser(db, "mv-dis@ogr.balikesir.edu.tr", [])).id);
    otherMember = await loadActor(db, (await makeUser(db, "mv-eski@ogr.balikesir.edu.tr", [{ role: "participant", eventId: other }])).id);
    const [a, b, f] = await db.insert(teams).values([
      { eventId: ev, name: "Piksel Ekip", position: 1 }, { eventId: ev, name: "Neon Ekip", position: 2 }, { eventId: other, name: "Eski Ekip", position: 9 },
    ]).returning({ id: teams.id });
    teamA = a!.id; teamB = b!.id; foreignTeam = f!.id;
  });

  it("yalnızca bu etkinliğin kişi ve takımları etiketlenebilir", async () => {
    await expect(uploadMedia(db, p1, ev, { people: [otherMember.userId] }, png(1), store)).rejects.toMatchObject({ fields: { people: expect.any(Array) } });
    await expect(uploadMedia(db, p1, ev, { teams: [foreignTeam] }, png(1), store)).rejects.toBeInstanceOf(ValidationError);
    await expect(uploadMedia(db, p1, ev, { visibility: "gizli" }, png(1), store)).rejects.toBeInstanceOf(ValidationError);
    const opts = await taggable(db, p1, ev);
    expect(opts.teams.map((t) => t.name)).toEqual(["Piksel Ekip", "Neon Ekip"]);
    expect(opts.people.map((p) => p.userId)).toEqual(expect.arrayContaining([p1.userId, p2.userId, org.userId]));
    expect(opts.people.map((p) => p.userId)).not.toContain(stranger.userId);
    expect(await taggable(db, stranger, ev)).toEqual({ people: [], teams: [] });
  });

  it("etkinliğe özel paylaşım yalnızca etkinlik üyelerine; canlı duvar, arşiv ve önbellek dışında", async () => {
    const e = await uploadMedia(db, p1, ev, { caption: "Ekip içi", visibility: "event", people: [p2.userId], teams: [teamA] }, png(2), store);
    const pub = await uploadMedia(db, p1, ev, { caption: "Herkese", visibility: "public", teams: [teamB] }, png(3), store);
    eventOnly = e.id; publicOne = pub.id;
    // Onay beklerken görünürlük ne olursa olsun yalnızca yükleyen ve moderatör görür.
    await expect(readMediaFile(db, p2, eventOnly, store)).rejects.toBeInstanceOf(NotFoundError);
    expect((await moderationQueue(db, org, ev)).pending.find((m) => m.id === eventOnly)?.visibility).toBe("event");
    await moderateMedia(db, org, eventOnly, { decision: "approve" });
    await moderateMedia(db, org, publicOne, { decision: "approve" });

    expect((await mediaWall(db, p2, ev)).items.map((m) => m.id)).toEqual(expect.arrayContaining([eventOnly, publicOne]));
    expect((await mediaWall(db, null, ev)).items.map((m) => m.id)).toEqual([publicOne]);
    expect((await mediaWall(db, stranger, ev)).items.map((m) => m.id)).toEqual([publicOne]);
    await expect(mediaDetail(db, null, eventOnly)).rejects.toBeInstanceOf(NotFoundError);
    await expect(readMediaFile(db, stranger, eventOnly, store)).rejects.toBeInstanceOf(NotFoundError);
    expect((await readMediaFile(db, p2, eventOnly, store)).public).toBe(false);
    expect((await readMediaFile(db, null, publicOne, store)).public).toBe(true);
    expect((await liveWall(db, ev)).map((m) => m.id)).toEqual([publicOne]);
    expect((await archiveMedia(db, ev)).map((m) => m.id)).toEqual([publicOne]);
  });

  it("takım etiketi herkese, kişi etiketi yalnızca üyelere görünür; takım ve 'etiketlendiklerim' süzgeci", async () => {
    const forMember = (await mediaDetail(db, p2, eventOnly)).item;
    expect(forMember.teams.map((t) => t.name)).toEqual(["Piksel Ekip"]);
    expect(forMember.people).toEqual([{ userId: p2.userId, name: "mv-p2", me: true }]);
    const anon = (await mediaDetail(db, null, publicOne)).item;
    expect(anon.teams.map((t) => t.name)).toEqual(["Neon Ekip"]);
    expect(anon.people).toEqual([]);

    expect((await mediaWall(db, p2, ev, { teamId: teamA })).items.map((m) => m.id)).toEqual([eventOnly]);
    expect((await mediaWall(db, p2, ev, { mine: true })).items.map((m) => m.id)).toEqual([eventOnly]);
    expect((await mediaWall(db, p1, ev, { mine: true })).items).toHaveLength(0);
    // Üye olmayan, takım süzgeciyle etkinliğe özel içeriği göremez.
    expect((await mediaWall(db, null, ev, { teamId: teamA })).items).toHaveLength(0);
    expect((await mediaWall(db, null, ev)).teams.map((t) => t.name)).toEqual(["Neon Ekip"]);
  });

  it("etiketlenen kişi etiketini kaldırır; başkası kaldıramaz", async () => {
    await expect(untagMe(db, p1, eventOnly)).rejects.toBeInstanceOf(NotFoundError);
    await untagMe(db, p2, eventOnly);
    expect((await mediaDetail(db, p2, eventOnly)).item.people).toEqual([]);
    const [log] = await db.select().from(auditLogs).where(eq(auditLogs.action, "media.untagged_self"));
    expect(log?.actorId).toBe(p2.userId);
  });

  it("görünürlüğü yalnızca paylaşan ya da moderatör değiştirir; herkese açılınca arşive girer", async () => {
    await expect(setMediaVisibility(db, p2, eventOnly, { visibility: "public" })).rejects.toBeInstanceOf(ForbiddenError);
    await setMediaVisibility(db, p1, eventOnly, { visibility: "public" });
    expect((await mediaWall(db, null, ev)).items.map((m) => m.id)).toContain(eventOnly);
    await setMediaVisibility(db, org, publicOne, { visibility: "event" });
    expect((await liveWall(db, ev)).map((m) => m.id)).toEqual([eventOnly]);
    const [log] = await db.select().from(auditLogs).where(eq(auditLogs.action, "media.visibility_changed"));
    expect(log?.data).toEqual({ from: "event", to: "public" });
  });

  it("arşiv sayfası etkinliğe özel kareyi göstermez", async () => {
    await db.update(events).set({ status: "archived" }).where(eq(events.id, ev));
    const a = await getArchivedEvent(db, "dino-jam-2027");
    expect(a.media.map((m) => m.id)).toEqual([eventOnly]);
    await db.update(events).set({ status: "published" }).where(eq(events.id, ev));
  });
});
