import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { auditLogs, events, gameVersions } from "@/server/db/schema";
import { ConflictError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import { finalizeGame, getTeamGame, saveGameInfo, saveVersion, unfinalizeGame } from "@/server/services/games";
import { extendJam } from "@/server/services/jam";
import { commitTeams, myTeam, setSkill } from "@/server/services/teams";
import { memoryStore } from "@/server/storage";
import { freshDb, makeUser } from "../helpers";

const page = (s: string) => ({ name: "index.html", bytes: new TextEncoder().encode(`<!doctype html><p>${s}</p>`) });

describe("AT-13 · Son tarihten sonra oyun teslimi ve değişikliği engellenir (FR-12.1)", () => {
  let db: Db; let ev: string; let org: Actor; let p: Actor; let team: string;
  const store = memoryStore();
  const end = new Date("2027-03-22T10:00:00Z");
  const before = new Date(end.getTime() - 1000);

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    await db.update(events).set({ jamStartsAt: new Date("2027-03-20T10:00:00Z"), jamEndsAt: end }).where(eq(events.id, ev));
    org = await loadActor(db, (await makeUser(db, "at13-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    const ps: Actor[] = [];
    for (let i = 0; i < 3; i++) {
      const a = await loadActor(db, (await makeUser(db, `at13-p${i}@ogr.balikesir.edu.tr`, [{ role: "participant", eventId: ev }])).id);
      await setSkill(db, a, ev, a.userId, i === 0 ? "designer" : "developer");
      ps.push(a);
    }
    await commitTeams(db, org, ev, 1);
    p = ps[0]!;
    team = (await myTeam(db, p, ev))!.id;
  });

  it("son tarihten bir saniye önce sürüm kaydedilir ve kesinleştirilir", async () => {
    await saveGameInfo(db, p, team, { title: "Yankı Mağarası", description: "Sesle yön bulan bir dino." }, before);
    const v = await saveVersion(db, p, team, { notes: "ilk" }, page("v1"), before, store);
    expect(v.number).toBe(1);
    await finalizeGame(db, p, team, { versionId: v.id }, before);
    await unfinalizeGame(db, p, team, before);
  });

  it("son tarih anında ve sonrasında yeni sürüm reddedilir; satır ve dosya yazılmaz, denetim izi kalır", async () => {
    const blobs = store.size();
    for (const t of [end, new Date(end.getTime() + 60_000)]) {
      await expect(saveVersion(db, p, team, { notes: "geç" }, page("geç"), t, store)).rejects.toBeInstanceOf(ConflictError);
      await expect(saveVersion(db, p, team, { notes: "geç", externalUrl: "https://ornek.itch.io/oyun" }, undefined, t, store)).rejects.toBeInstanceOf(ConflictError);
    }
    expect(store.size()).toBe(blobs);
    expect(await db.select().from(gameVersions)).toHaveLength(1);
    const late = await db.select().from(auditLogs).where(eq(auditLogs.action, "game.late_rejected"));
    expect(late.length).toBeGreaterThanOrEqual(1);
  });

  it("son tarihten sonra bilgi değişikliği, kesinleştirme ve geri alma da reddedilir", async () => {
    const after = new Date(end.getTime() + 1);
    const [v] = await db.select().from(gameVersions);
    await expect(saveGameInfo(db, p, team, { title: "Başka ad", description: "" }, after)).rejects.toBeInstanceOf(ConflictError);
    await expect(finalizeGame(db, p, team, { versionId: v!.id }, after)).rejects.toBeInstanceOf(ConflictError);
    const g = await getTeamGame(db, p, team, after);
    expect(g.locked).toBe(true);
    expect(g.game!.title).toBe("Yankı Mağarası");
    await expect(unfinalizeGame(db, p, team, after)).rejects.toBeInstanceOf(ConflictError);
  });

  it("organizatör süreyi uzatırsa son tarih ileri kayar ve teslim yeniden açılır", async () => {
    await extendJam(db, org, ev, { minutes: 30, reason: "Elektrik kesintisi yaşandı" }, before);
    const v = await saveVersion(db, p, team, { notes: "uzatmada" }, page("v2"), new Date(end.getTime() + 60_000), store);
    expect(v.number).toBe(2);
    await expect(saveVersion(db, p, team, { notes: "geç" }, page("v3"), new Date(end.getTime() + 30 * 60_000), store)).rejects.toBeInstanceOf(ConflictError);
  });
});
