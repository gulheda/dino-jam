import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { ConflictError, NotFoundError } from "@/server/errors";
import { getArchivedEvent, listArchive } from "@/server/services/archive";
import { setEventStatus } from "@/server/services/event-admin";
import { publishThemeVersion } from "@/server/services/events";
import { setPublished } from "@/server/services/games";
import { addAward, saveJuryScore, setResultsSchedule } from "@/server/services/jury";
import { freshDb } from "../helpers";
import { AFTER, DURING, juryFixture } from "../jury-fixture";

const sc = (e: number) => ({ "Eğlence": e, "Tema uyumu": e, "Görsel ve ses": e, "Teknik": e });
const REVEAL = new Date("2027-03-23T09:00:00Z");

describe("etkinlik arşivi ve Hall of Fame (FR-18.1)", () => {
  let db: Db; let f: Awaited<ReturnType<typeof juryFixture>>;

  beforeAll(async () => {
    db = await freshDb();
    f = await juryFixture(db, "ar", { teamCount: 4, juryCount: 2, finalize: 3 });
    const G = f.teams.map((t) => t.gameId);
    for (const j of f.jury) {
      await saveJuryScore(db, j, G[0]!, { scores: sc(9), feedback: "GIZLI-JURI-YORUMU", submit: true }, DURING);
      await saveJuryScore(db, j, G[1]!, { scores: sc(7), feedback: "", submit: true }, DURING);
      await saveJuryScore(db, j, G[2]!, { scores: sc(5), feedback: "", submit: true }, DURING);
    }
    await addAward(db, f.org, f.ev, { name: "Birincilik", kind: "rank", rank: "1" });
    for (const g of G.slice(0, 2)) await setPublished(db, f.org, g, true);
    await setResultsSchedule(db, f.org, f.ev, { resultsRevealAt: REVEAL.toISOString() }, DURING);
  });

  it("yalnızca arşivlenmiş etkinlikler listelenir; yıl filtresi çalışır", async () => {
    const all = await listArchive(db);
    expect(all.events.map((e) => e.slug)).toEqual(["dino-jam-2025"]);
    expect(all.years).toEqual([2025]);
    expect((await listArchive(db, { year: 2025 })).events).toHaveLength(1);
    expect((await listArchive(db, { year: 1999 })).events).toHaveLength(0);
    // Yayındaki ve taslak etkinlik arşiv sayfasında açılmaz
    await expect(getArchivedEvent(db, "dino-jam-2027", AFTER)).rejects.toBeInstanceOf(NotFoundError);
    await expect(getArchivedEvent(db, "dino-jam-2026", AFTER)).rejects.toBeInstanceOf(NotFoundError);
    await expect(getArchivedEvent(db, "yok-boyle", AFTER)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("arşiv kendi tema sürümünü korur; başka etkinliğe yeni tema yayımlamak etkilemez (AT-20)", async () => {
    const before = (await getArchivedEvent(db, "dino-jam-2025", AFTER)).tokens;
    expect(before["color-accent-glow"]).toBe("#B8683A");
    await publishThemeVersion(db, f.org, f.ev, { "color-accent-glow": "#FF00AA" });
    expect((await getArchivedEvent(db, "dino-jam-2025", AFTER)).tokens).toEqual(before);
    expect((await listArchive(db)).events[0]!.tokens["color-accent-glow"]).toBe("#B8683A");
  });

  it("arşivlenen etkinlik: istatistik, kürsü, ödüller ve yalnızca yayındaki oyunlar", async () => {
    await setEventStatus(db, f.org, f.ev, "archived");
    const list = await listArchive(db);
    expect(list.years).toEqual([2027, 2025]);
    expect(list.events.find((e) => e.slug === "dino-jam-2027")).toMatchObject({ teams: 4, games: 3, tokens: { "color-accent-glow": "#FF00AA" } });

    const a = await getArchivedEvent(db, "dino-jam-2027", AFTER);
    expect(a.stats).toMatchObject({ participants: 12, teams: 4, games: 3, publishedGames: 2, votes: 0 });
    expect(a.stages).toHaveLength(7);
    expect(a.games.map((g) => g.gameId).sort()).toEqual(f.teams.slice(0, 2).map((t) => t.gameId).sort());
    expect(a.results!.podium.map((p) => [p.place, p.gameId])).toEqual([[1, f.teams[0]!.gameId], [2, f.teams[1]!.gameId], [3, f.teams[2]!.gameId]]);
    expect(a.results!.awards[0]!.winners.map((w) => w.gameId)).toEqual([f.teams[0]!.gameId]);
  });

  it("sonuç açıklanmadan kazanan gösterilmez (FR-13.3)", async () => {
    const early = await getArchivedEvent(db, "dino-jam-2027", DURING);
    expect(early.results).toBeNull();
  });

  it("kişisel veri yayımlanmaz (NFR-SEC.7)", async () => {
    const json = JSON.stringify([await getArchivedEvent(db, "dino-jam-2027", AFTER), await listArchive(db)]);
    const people = await db.select({ email: users.email, fullName: users.fullName }).from(users);
    expect(people.length).toBeGreaterThan(10);
    for (const p of people) {
      expect(json).not.toContain(p.email);
      expect(json).not.toContain(`"${p.fullName}"`);
    }
    expect(json).not.toContain("GIZLI-JURI-YORUMU");
    expect(json).not.toMatch(/email|studentNo|phone|juryId|feedback/);
  });

  it("arşiv salt okunur: tekrar yayına alınamaz", async () => {
    await expect(setEventStatus(db, f.org, f.ev, "published")).rejects.toBeInstanceOf(ConflictError);
  });
});
