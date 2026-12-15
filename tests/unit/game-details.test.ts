import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { pixelScene } from "@/server/db/seed-media";
import { auditLogs, events, gameMedia, teamMembers, users } from "@/server/db/schema";
import { ConflictError, NotFoundError, ValidationError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import {
  addGameMedia, finalizeGame, getGamePage, getTeamGame, readGameMedia, removeGameMedia, saveGameInfo, saveVersion, setPublished, shortName,
} from "@/server/services/games";
import { listPublishedGames } from "@/server/services/jury";
import { commitTeams, myTeam, setSkill } from "@/server/services/teams";
import { memoryStore } from "@/server/storage";
import { freshDb, makeUser } from "../helpers";

const png = (seed: number) => pixelScene({ sky: "#163A73", ground: "#3FAF4A", sun: "#F2C14E", building: "#B8683A", dinoX: 14, seed });
/** En küçük geçerli MP4: ftyp + boş mdat kutusu. */
const mp4 = () => {
  const ftyp = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 2, 0, 0x69, 0x73, 0x6f, 0x6d, 0x6d, 0x70, 0x34, 0x31]);
  const mdat = new Uint8Array([0, 0, 0, 16, 0x6d, 0x64, 0x61, 0x74, 1, 2, 3, 4, 5, 6, 7, 8]);
  return new Uint8Array([...ftyp, ...mdat]);
};
const page = { name: "index.html", bytes: new TextEncoder().encode("<!doctype html><p>oyun</p>") };

/** FEAT-25 · Ödev 12: oyun künyesi, kapak, ekran görüntüleri, tanıtım videosu, kaynak kodu, oynanış, üye görevleri. */
describe("oyun kaydı ayrıntıları", () => {
  let db: Db; let ev: string; let org: Actor; let p: Actor; let mates: Actor[]; let team: string; let outsider: Actor;
  const store = memoryStore();
  const now = new Date("2027-03-21T10:00:00Z");

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    await db.update(events).set({ jamStartsAt: new Date("2027-03-20T10:00:00Z"), jamEndsAt: new Date("2027-03-22T10:00:00Z") }).where(eq(events.id, ev));
    org = await loadActor(db, (await makeUser(db, "gd-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    mates = [];
    for (let i = 0; i < 3; i++) {
      const a = await loadActor(db, (await makeUser(db, `gd-p${i}@ogr.balikesir.edu.tr`, [{ role: "participant", eventId: ev }])).id);
      await setSkill(db, a, ev, a.userId, i === 0 ? "designer" : "developer");
      await db.update(users).set({ fullName: ["Ada Yıldız", "Ege Kaya", "Su Demir"][i]! }).where(eq(users.id, a.userId));
      mates.push(a);
    }
    await commitTeams(db, org, ev, 1);
    p = mates[0]!;
    team = (await myTeam(db, p, ev))!.id;
    outsider = await loadActor(db, (await makeUser(db, "gd-out@ogr.balikesir.edu.tr", [])).id);
  });

  it("künye ve üye görevleri kaydedilir; başka takımdan kimlik yok sayılır; http bağlantı reddedilir", async () => {
    const base = { title: "Yankı Mağarası", description: "Sesle yön bulan bir dino." };
    await expect(saveGameInfo(db, p, team, { ...base, sourceUrl: "http://github.com/x/y" }, now)).rejects.toBeInstanceOf(ValidationError);
    await expect(saveGameInfo(db, p, team, { ...base, roles: { [p.userId]: "x".repeat(81) } }, now)).rejects.toMatchObject({ fields: { roles: expect.any(Array) } });
    await saveGameInfo(db, p, team, {
      ...base, genre: "Bulmaca", engine: "Godot", technologies: "GDScript, Aseprite", howToPlay: "Ok tuşları: yürü. Boşluk: bağır.",
      sourceUrl: "https://github.com/ornek/yanki", trailerUrl: "https://video.example.test/yanki",
      roles: { [p.userId]: "Piksel sanat", [mates[1]!.userId]: "Programlama", [outsider.userId]: "Sızma" },
    }, now);
    const g = await getTeamGame(db, p, team, now);
    expect(g.game).toMatchObject({ genre: "Bulmaca", engine: "Godot", sourceUrl: "https://github.com/ornek/yanki", howToPlay: "Ok tuşları: yürü. Boşluk: bağır." });
    expect(g.members.find((m) => m.userId === p.userId)?.gameRole).toBe("Piksel sanat");
    expect(g.members.find((m) => m.userId === mates[2]!.userId)?.gameRole).toBeNull();
    expect(await db.select().from(teamMembers).where(eq(teamMembers.userId, outsider.userId))).toHaveLength(0);
    // Boş bırakılan alan null olur.
    await saveGameInfo(db, p, team, { ...base, genre: "Bulmaca", engine: "", howToPlay: "Ok tuşları: yürü. Boşluk: bağır.", trailerUrl: "https://video.example.test/yanki", roles: { [mates[1]!.userId]: "" } }, now);
    const g2 = await getTeamGame(db, p, team, now);
    expect(g2.game?.engine).toBeNull();
    expect(g2.members.find((m) => m.userId === mates[1]!.userId)?.gameRole).toBeNull();
  });

  it("kapak tektir, en çok 6 ekran görüntüsü, video yalnızca MP4/MOV; yanlış tür reddedilir", async () => {
    await addGameMedia(db, p, team, { kind: "cover" }, png(1), store, now);
    await addGameMedia(db, p, team, { kind: "cover" }, png(2), store, now);
    const covers = (await getTeamGame(db, p, team, now)).media.filter((m) => m.kind === "cover");
    expect(covers).toHaveLength(1);
    expect(store.size()).toBe(1); // eski kapak depodan silindi
    await expect(addGameMedia(db, p, team, { kind: "trailer" }, png(3), store, now)).rejects.toBeInstanceOf(ValidationError);
    await expect(addGameMedia(db, p, team, { kind: "cover" }, mp4(), store, now)).rejects.toBeInstanceOf(ValidationError);
    await expect(addGameMedia(db, p, team, { kind: "cover" }, new TextEncoder().encode("<svg onload=alert(1)>"), store, now)).rejects.toBeInstanceOf(ValidationError);
    await addGameMedia(db, p, team, { kind: "trailer" }, mp4(), store, now);
    for (let i = 0; i < 6; i++) await addGameMedia(db, p, team, { kind: "screenshot" }, png(10 + i), store, now);
    await expect(addGameMedia(db, p, team, { kind: "screenshot" }, png(20), store, now)).rejects.toBeInstanceOf(ConflictError);
    const shot = (await getTeamGame(db, p, team, now)).media.find((m) => m.kind === "screenshot")!;
    await removeGameMedia(db, p, team, shot.id, store, now);
    expect((await getTeamGame(db, p, team, now)).media.filter((m) => m.kind === "screenshot")).toHaveLength(5);
    const logs = await db.select({ action: auditLogs.action }).from(auditLogs).where(eq(auditLogs.entity, "game"));
    expect(logs.map((l) => l.action)).toEqual(expect.arrayContaining(["game.media_added", "game.media_removed"]));
  });

  it("takım dışı kişi görsel ekleyemez; son tarihten sonra eklenemez", async () => {
    await expect(addGameMedia(db, outsider, team, { kind: "screenshot" }, png(30), store, now)).rejects.toThrow();
    await expect(addGameMedia(db, p, team, { kind: "screenshot" }, png(31), store, new Date("2027-03-22T10:00:01Z"))).rejects.toBeInstanceOf(ConflictError);
  });

  it("yayından önce görseller ve oyun sayfası yabancıya 404; yayında herkese açık, soyadı kısaltılır", async () => {
    const g = (await getTeamGame(db, p, team, now)).game!;
    const coverId = (await db.select({ id: gameMedia.id }).from(gameMedia).where(eq(gameMedia.kind, "cover")))[0]!.id;
    await expect(readGameMedia(db, null, coverId, store)).rejects.toBeInstanceOf(NotFoundError);
    await expect(readGameMedia(db, outsider, coverId, store)).rejects.toBeInstanceOf(NotFoundError);
    expect((await readGameMedia(db, p, coverId, store)).public).toBe(false);

    const v = await saveVersion(db, p, team, { notes: "" }, page, now, store);
    await finalizeGame(db, p, team, { versionId: v.id }, now);
    await setPublished(db, org, g.id, true, now);
    const file = await readGameMedia(db, null, coverId, store);
    expect(file).toMatchObject({ contentType: "image/png", public: true });

    const pub = await getGamePage(db, null, g.id);
    expect(pub).toMatchObject({ genre: "Bulmaca", howToPlay: expect.stringContaining("Ok tuşları"), trailerUrl: "https://video.example.test/yanki" });
    expect(pub.cover).not.toBeNull();
    expect(pub.screenshots).toHaveLength(5);
    expect(pub.trailer?.contentType).toBe("video/mp4");
    expect(pub.credits.every((c) => /^\S+( \S+)* \S\.$/.test(c.name))).toBe(true);
    expect(pub.credits.map((c) => c.role)).toContain("Piksel sanat");
    expect(JSON.stringify(pub)).not.toContain("@ogr.balikesir.edu.tr");
    const own = await getGamePage(db, p, g.id);
    expect(own.credits.some((c) => !c.name.endsWith("."))).toBe(true);
    const listed = (await listPublishedGames(db, now)).find((x) => x.gameId === g.id);
    expect(listed).toMatchObject({ genre: "Bulmaca", coverId });
  });

  it("yayındaki oyunun görselleri değiştirilemez", async () => {
    await expect(addGameMedia(db, p, team, { kind: "screenshot" }, png(40), store, now)).rejects.toBeInstanceOf(ConflictError);
  });

  it("soyadı kısaltma", () => {
    expect(shortName("Ayşe Nur İnce")).toBe("Ayşe Nur İ.");
    expect(shortName("Cem")).toBe("Cem");
    expect(shortName("  ılgaz   ırmak ")).toBe("ılgaz I.");
  });
});
