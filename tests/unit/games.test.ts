import { eq } from "drizzle-orm";
import { strToU8, zipSync } from "fflate";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { auditLogs, events } from "@/server/db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import {
  finalizeGame, getGamePage, getTeamGame, listEventGames, myGameSummary, resolvePlayAsset, saveGameInfo, saveVersion, setPublished, unfinalizeGame,
} from "@/server/services/games";
import { commitTeams, myTeam, setSkill } from "@/server/services/teams";
import { memoryStore } from "@/server/storage";
import { freshDb, makeUser } from "../helpers";

describe("oyun teslimi (FR-12.1, FR-12.2)", () => {
  let db: Db; let ev: string; let org: Actor; let jury: Actor; let a: Actor; let b: Actor; let teamA: string; let teamB: string;
  const store = memoryStore();
  const now = new Date("2027-03-21T10:00:00Z");
  const zip = zipSync({ "dist/index.html": strToU8("<!doctype html><script src=js/main.js></script>"), "dist/js/main.js": strToU8("console.log(1)") });

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    await db.update(events).set({ jamStartsAt: new Date("2027-03-20T10:00:00Z"), jamEndsAt: new Date("2027-03-22T10:00:00Z") }).where(eq(events.id, ev));
    org = await loadActor(db, (await makeUser(db, "g-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    jury = await loadActor(db, (await makeUser(db, "g-juri@balikesir.edu.tr", [{ role: "jury", eventId: ev }])).id);
    const ps: Actor[] = [];
    for (let i = 0; i < 6; i++) {
      const x = await loadActor(db, (await makeUser(db, `g-p${i}@ogr.balikesir.edu.tr`, [{ role: "participant", eventId: ev }])).id);
      await setSkill(db, x, ev, x.userId, i < 2 ? "designer" : "developer");
      ps.push(x);
    }
    await commitTeams(db, org, ev, 5);
    // 6 kişi, takım başına 3: iki takım. a ve b iki tasarımcı, ayrı takımlara düşer (minDesigners 1).
    a = ps[0]!; b = ps[1]!;
    teamA = (await myTeam(db, a, ev))!.id;
    teamB = (await myTeam(db, b, ev))!.id;
    expect(teamA).not.toBe(teamB);
  });

  it("üye olmayan takımın oyununu göremez ve değiştiremez", async () => {
    await expect(getTeamGame(db, b, teamA, now)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(saveGameInfo(db, b, teamA, { title: "Sızma", description: "" }, now)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(saveVersion(db, b, teamA, { notes: "" }, { name: "a.zip", bytes: zip }, now, store)).rejects.toBeInstanceOf(ForbiddenError);
    expect((await getTeamGame(db, org, teamA, now)).game).toBeNull();
  });

  it("sürümler sırayla numaralanır; paket hataları alan hatası olur; ilk sürüm oyun kaydını açar", async () => {
    await expect(saveVersion(db, a, teamA, { notes: "" }, { name: "a.exe", bytes: zip }, now, store)).rejects.toBeInstanceOf(ValidationError);
    await expect(saveVersion(db, a, teamA, { notes: "" }, undefined, now, store)).rejects.toBeInstanceOf(ValidationError);
    await expect(saveVersion(db, a, teamA, { notes: "", externalUrl: "http://duz.example" }, undefined, now, store)).rejects.toBeInstanceOf(ValidationError);
    const v1 = await saveVersion(db, a, teamA, { notes: "ilk build" }, { name: "oyun.zip", bytes: zip }, now, store);
    const v2 = await saveVersion(db, a, teamA, { notes: "itch" }, { name: "", bytes: new Uint8Array() }, now, store).catch(() => null);
    expect(v2).toBeNull();
    const v3 = await saveVersion(db, a, teamA, { notes: "itch", externalUrl: "https://ornek.itch.io/yanki" }, undefined, now, store);
    expect([v1.number, v3.number]).toEqual([1, 2]);
    const g = await getTeamGame(db, a, teamA, now);
    expect(g.game!.title).toBe(g.team.name);
    expect(g.versions.map((v) => v.number)).toEqual([2, 1]);
    expect(g.versions[1]).toMatchObject({ kind: "zip", entryPath: "index.html" });
    const asset = await resolvePlayAsset(db, store, g.versions[1]!.playKey, "js/main.js");
    expect(asset).toMatchObject({ contentType: "text/javascript; charset=utf-8" });
    expect(new TextDecoder().decode(asset!.bytes)).toBe("console.log(1)");
    expect(await resolvePlayAsset(db, store, g.versions[1]!.playKey, "../x")).toBeNull();
    expect(await resolvePlayAsset(db, store, "yanlis-anahtar-yanlis-anahtar-00", "index.html")).toBeNull();
    const [log] = await db.select().from(auditLogs).where(eq(auditLogs.action, "game.version_saved"));
    expect(log!.data).toMatchObject({ number: 1, kind: "zip" });
  });

  it("kesinleştirme: başka takımın sürümü kabul edilmez; kesinleşmişken yeni sürüm ve bilgi değişikliği 409", async () => {
    const vb = await saveVersion(db, b, teamB, { notes: "" }, { name: "b.html", bytes: strToU8("<p>b") }, now, store);
    await expect(finalizeGame(db, a, teamA, { versionId: vb.id }, now)).rejects.toBeInstanceOf(NotFoundError);
    const g = await getTeamGame(db, a, teamA, now);
    await finalizeGame(db, a, teamA, { versionId: g.versions[1]!.id }, now);
    await expect(saveVersion(db, a, teamA, { notes: "" }, { name: "c.html", bytes: strToU8("<p>c") }, now, store)).rejects.toBeInstanceOf(ConflictError);
    const after = await getTeamGame(db, a, teamA, now);
    expect(after.game).toMatchObject({ status: "submitted", finalVersionId: g.versions[1]!.id });
    expect((await myGameSummary(db, a, ev))).toMatchObject({ status: "submitted", versions: 2 });
  });

  it("yayın: yalnızca organizatör, yalnızca kesinleşmiş oyun; yayındaki oyunu takım geri alamaz", async () => {
    const gb = (await getTeamGame(db, b, teamB, now)).game!;
    const ga = (await getTeamGame(db, a, teamA, now)).game!;
    await expect(setPublished(db, a, ga.id, true)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setPublished(db, org, gb.id, true)).rejects.toBeInstanceOf(ConflictError);
    await setPublished(db, org, ga.id, true, now);
    await expect(unfinalizeGame(db, a, teamA, now)).rejects.toBeInstanceOf(ConflictError);
    const list = await listEventGames(db, org, ev);
    expect(list.find((x) => x.id === ga.id)).toMatchObject({ status: "published", versions: 2 });
    await expect(listEventGames(db, jury, ev)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("oyun sayfası: yayındaki oyun herkese; taslak yalnızca takım, organizatör ve jüriye (yoksa 404)", async () => {
    const ga = (await getTeamGame(db, a, teamA, now)).game!;
    const gb = (await getTeamGame(db, b, teamB, now)).game!;
    const pub = await getGamePage(db, null, ga.id);
    expect(pub.version!.kind).toBe("zip");
    expect(pub.preview).toBe(false);
    await expect(getGamePage(db, null, gb.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(getGamePage(db, a, gb.id)).rejects.toBeInstanceOf(NotFoundError);
    expect((await getGamePage(db, b, gb.id)).preview).toBe(true);
    expect((await getGamePage(db, org, gb.id)).version).not.toBeNull();
    // Eski sürüm önizlemesi yalnızca takım/organizatöre; herkese açık sayfada yok sayılır.
    expect((await getGamePage(db, a, ga.id, { versionNumber: 2 })).version!.kind).toBe("link");
    expect((await getGamePage(db, null, ga.id, { versionNumber: 2 })).version!.kind).toBe("zip");
    await setPublished(db, org, ga.id, false, now);
    await expect(getGamePage(db, null, ga.id)).rejects.toBeInstanceOf(NotFoundError);
    expect((await getGamePage(db, jury, ga.id)).version!.id).toBe(ga.finalVersionId);
    await unfinalizeGame(db, a, teamA, now);
    expect((await getTeamGame(db, a, teamA, now)).game!.status).toBe("draft");
  });
});
