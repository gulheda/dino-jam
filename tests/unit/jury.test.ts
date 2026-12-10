import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import { updateEventSettings } from "@/server/services/event-settings";
import { setPublished } from "@/server/services/games";
import {
  addAward, castVote, deleteAward, getPublicResults, getResultsPreview, juryProgress, listJuryGames, myVote, saveJuryScore, setResultsSchedule, teamFeedback,
} from "@/server/services/jury";
import { freshDb, makeUser } from "../helpers";
import { AFTER, DURING, juryFixture } from "../jury-fixture";

const sc = (e: number, t: number, g: number, k: number) => ({ "Eğlence": e, "Tema uyumu": t, "Görsel ve ses": g, "Teknik": k });
const REVEAL = new Date("2027-03-23T09:00:00Z");

describe("jüri ve sonuçlar (FR-13.1–13.4)", () => {
  let db: Db; let f: Awaited<ReturnType<typeof juryFixture>>; let J: Actor[]; let G: string[];

  beforeAll(async () => {
    db = await freshDb();
    f = await juryFixture(db, "jr", { teamCount: 4, juryCount: 3, finalize: 3 });
    J = f.jury; G = f.teams.map((t) => t.gameId);
  });

  it("puan doğrulama: her kriter 0–10 tam sayı; kesinleşmemiş oyun puanlanamaz", async () => {
    await expect(saveJuryScore(db, J[0]!, G[0]!, { scores: { "Eğlence": 5 }, feedback: "", submit: false }, DURING)).rejects.toBeInstanceOf(ValidationError);
    await expect(saveJuryScore(db, J[0]!, G[0]!, { scores: sc(11, 1, 1, 1), feedback: "", submit: false }, DURING)).rejects.toBeInstanceOf(ValidationError);
    await expect(saveJuryScore(db, J[0]!, G[0]!, { scores: sc(1.5, 1, 1, 1), feedback: "", submit: false }, DURING)).rejects.toBeInstanceOf(ValidationError);
    await expect(saveJuryScore(db, J[0]!, G[3]!, { scores: sc(5, 5, 5, 5), feedback: "", submit: true }, DURING)).rejects.toBeInstanceOf(ConflictError);
    await expect(saveJuryScore(db, J[0]!, "00000000-0000-0000-0000-000000000000", { scores: sc(5, 5, 5, 5), feedback: "", submit: true }, DURING)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("puanlar, taslak ve eksik takibi", async () => {
    for (const j of [J[0]!, J[1]!]) await saveJuryScore(db, j, G[0]!, { scores: sc(8, 8, 8, 8), feedback: "Akıcı ve eğlenceli.", submit: "on" }, DURING);
    await saveJuryScore(db, J[2]!, G[0]!, { scores: sc(0, 0, 0, 0), feedback: "", submit: false }, DURING); // taslak: sayılmaz
    for (const j of J) {
      await saveJuryScore(db, j, G[1]!, { scores: sc(10, 6, 5, 6), feedback: "Tema yorumu zayıf.", submit: true }, DURING);
      await saveJuryScore(db, j, G[2]!, { scores: sc(8, 8, 8, 4), feedback: "", submit: true }, DURING);
    }
    const mine = await listJuryGames(db, J[2]!, f.ev);
    expect(Object.fromEntries(mine.games.map((g) => [g.gameId, g.myStatus]))).toEqual({ [G[0]!]: "draft", [G[1]!]: "submitted", [G[2]!]: "submitted" });
    expect(mine).toMatchObject({ done: 2, total: 3 });
    await expect(listJuryGames(db, f.org, f.ev)).rejects.toBeInstanceOf(ForbiddenError);
    const prog = await juryProgress(db, f.org, f.ev);
    expect(prog.missing).toBe(1);
    expect(prog.jurors.find((x) => x.userId === J[2]!.userId)).toMatchObject({ submitted: 2, drafts: 1 });
    await expect(juryProgress(db, J[0]!, f.ev)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("sıralama: taslak sayılmaz; eşitlik kriter sırasıyla ya da paylaşılarak çözülür", async () => {
    let p = await getResultsPreview(db, f.org, f.ev);
    expect(p.ranking.map((r) => [r.gameId, r.place, r.total])).toEqual([[G[0], 1, 80], [G[1], 2, 70], [G[2], 3, 70]]);
    await updateEventSettings(db, f.org, f.ev, "jury", { criteria: [{ name: "Eğlence", weight: 30 }, { name: "Tema uyumu", weight: 25 }, { name: "Görsel ve ses", weight: 20 }, { name: "Teknik", weight: 25 }], tieBreak: "shared" });
    p = await getResultsPreview(db, f.org, f.ev);
    expect(p.ranking.map((r) => r.place)).toEqual([1, 2, 2]);
    expect(p.ranking[0]).toMatchObject({ juryCount: 2 });
  });

  it("ödüller: sıra, kriter (eşitse paylaşılır), özel, halkın favorisi", async () => {
    await expect(addAward(db, J[0]!, f.ev, { name: "x", kind: "rank", rank: "1" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(addAward(db, f.org, f.ev, { name: "İkincilik", kind: "rank", rank: "" })).rejects.toBeInstanceOf(ValidationError);
    await expect(addAward(db, f.org, f.ev, { name: "Ses", kind: "criterion", criterion: "Müzik" })).rejects.toBeInstanceOf(ValidationError);
    await expect(addAward(db, f.org, f.ev, { name: "Özel", kind: "special", gameId: G[3]! })).rejects.toBeInstanceOf(ValidationError);
    await addAward(db, f.org, f.ev, { name: "Birincilik", kind: "rank", rank: "1" });
    await addAward(db, f.org, f.ev, { name: "İkincilik", kind: "rank", rank: "2" });
    await addAward(db, f.org, f.ev, { name: "En iyi tema", kind: "criterion", criterion: "Tema uyumu" });
    await addAward(db, f.org, f.ev, { name: "Jüri özel", kind: "special", gameId: G[1]! });
    await addAward(db, f.org, f.ev, { name: "Halkın favorisi", kind: "public" });
    const tmp = await addAward(db, f.org, f.ev, { name: "Silinecek", kind: "public" });
    await deleteAward(db, f.org, tmp.id);

    for (const g of G.slice(0, 3)) await setPublished(db, f.org, g, true);
    const voters = await Promise.all([0, 1, 2].map(async (i) => loadActor(db, (await makeUser(db, `jr-v${i}@ogr.balikesir.edu.tr`)).id)));
    await castVote(db, voters[0]!, G[2]!, DURING); await castVote(db, voters[1]!, G[2]!, DURING); await castVote(db, voters[2]!, G[1]!, DURING);
    expect(await myVote(db, voters[0]!, f.ev)).toBe(G[2]);

    const p = await getResultsPreview(db, f.org, f.ev);
    const winners = Object.fromEntries(p.awards.map((a) => [a.name, a.winners.map((w) => w.gameId).sort()]));
    expect(winners).toEqual({
      "Birincilik": [G[0]], "İkincilik": [G[1], G[2]].sort(), "En iyi tema": [G[0], G[2]].sort(), "Jüri özel": [G[1]], "Halkın favorisi": [G[2]],
    });
  });

  it("planlı açıklama: önce sonuç ve oy sayısı sızmaz; sonra açılır, oylama ve ödül düzenleme kapanır", async () => {
    await expect(setResultsSchedule(db, J[0]!, f.ev, { resultsRevealAt: REVEAL.toISOString() }, DURING)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setResultsSchedule(db, f.org, f.ev, { resultsRevealAt: "2027-03-23T09:00:00Z", votingClosesAt: "2027-03-23T10:00:00Z" }, DURING)).rejects.toBeInstanceOf(ValidationError);
    await setResultsSchedule(db, f.org, f.ev, { resultsRevealAt: REVEAL.toISOString(), votingClosesAt: "2027-03-23T08:00:00Z" }, DURING);

    const before = await getPublicResults(db, "dino-jam-2027", new Date(REVEAL.getTime() - 1000));
    expect(before.revealed).toBe(false);
    expect(JSON.stringify(before)).not.toMatch(/total|votes|winners|Akıcı/);
    await expect(teamFeedback(db, f.teams[0]!.member, f.teams[0]!.id, new Date(REVEAL.getTime() - 1000))).rejects.toBeInstanceOf(ForbiddenError);

    const late = await loadActor(db, (await makeUser(db, "jr-late@ogr.balikesir.edu.tr")).id);
    await expect(castVote(db, late, G[0]!, new Date("2027-03-23T08:30:00Z"))).rejects.toBeInstanceOf(ConflictError);

    const after = await getPublicResults(db, "dino-jam-2027", AFTER);
    if (!after.revealed) throw new Error("açıklanmalıydı");
    expect(after.ranking[0]).toMatchObject({ gameId: G[0], place: 1 });
    expect(after.awards.find((a) => a.name === "Halkın favorisi")!.winners[0]!.gameId).toBe(G[2]);
    expect(JSON.stringify(after)).not.toContain(J[0]!.userId);

    const fb = await teamFeedback(db, f.teams[0]!.member, f.teams[0]!.id, AFTER);
    expect(fb).toEqual(["Akıcı ve eğlenceli.", "Akıcı ve eğlenceli."]);
    await expect(teamFeedback(db, f.teams[1]!.member, f.teams[0]!.id, AFTER)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(addAward(db, f.org, f.ev, { name: "Geç", kind: "public" }, AFTER)).rejects.toBeInstanceOf(ConflictError);
    await expect(setResultsSchedule(db, f.org, f.ev, { resultsRevealAt: "2027-04-01T00:00:00Z" }, AFTER)).rejects.toBeInstanceOf(ConflictError);
  });
});
