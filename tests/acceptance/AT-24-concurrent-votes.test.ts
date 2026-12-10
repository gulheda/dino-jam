import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { publicVotes } from "@/server/db/schema";
import { ConflictError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import { setPublished } from "@/server/services/games";
import { castVote, getResultsPreview } from "@/server/services/jury";
import { freshDb, makeUser } from "../helpers";
import { AFTER, juryFixture } from "../jury-fixture";

describe("AT-24 · Eş zamanlı halk oyları tutarlı kalır, mükerrer oy sayılmaz (FR-13.4)", () => {
  let db: Db; let f: Awaited<ReturnType<typeof juryFixture>>; const voters: Actor[] = [];

  beforeAll(async () => {
    db = await freshDb();
    f = await juryFixture(db, "at24", { teamCount: 2, juryCount: 1 });
    for (const t of f.teams) await setPublished(db, f.org, t.gameId, true);
    for (let i = 0; i < 30; i++) voters.push(await loadActor(db, (await makeUser(db, `at24-v${i}@ogr.balikesir.edu.tr`)).id));
  });

  it("30 kişi aynı anda, her biri üçer kez oy verir: tam 30 oy sayılır, fazlası 409", async () => {
    const [g1, g2] = f.teams.map((t) => t.gameId) as [string, string];
    const attempts = voters.flatMap((v, i) => [0, 1, 2].map((k) => castVote(db, v, (i + k) % 3 === 0 ? g2 : g1, AFTER)));
    const results = await Promise.allSettled(attempts);
    const ok = results.filter((r) => r.status === "fulfilled").length;
    const rejected = results.filter((r) => r.status === "rejected");
    expect(ok).toBe(30);
    expect(rejected).toHaveLength(60);
    for (const r of rejected) expect((r as PromiseRejectedResult).reason).toBeInstanceOf(ConflictError);
    const rows = await db.select().from(publicVotes).where(eq(publicVotes.eventId, f.ev));
    expect(rows).toHaveLength(30);
    expect(new Set(rows.map((r) => r.userId)).size).toBe(30);

    const preview = await getResultsPreview(db, f.org, f.ev);
    const byGame = Object.fromEntries(preview.ranking.map((r) => [r.gameId, r.votes]));
    expect(byGame[g1]! + byGame[g2]!).toBe(30);
    expect(byGame[g1]).toBe(rows.filter((r) => r.gameId === g1).length);
  });

  it("kendi takımının oyununa ve yayında olmayan oyuna oy verilemez", async () => {
    const member = f.teams[0]!.member;
    await expect(castVote(db, member, f.teams[0]!.gameId, AFTER)).rejects.toThrow();
    expect((await db.select().from(publicVotes).where(eq(publicVotes.userId, member.userId)))).toHaveLength(0);
    await setPublished(db, f.org, f.teams[1]!.gameId, false);
    const late = await loadActor(db, (await makeUser(db, "at24-late@ogr.balikesir.edu.tr")).id);
    await expect(castVote(db, late, f.teams[1]!.gameId, AFTER)).rejects.toThrow();
  });
});
