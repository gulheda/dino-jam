import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { events, juryScores } from "@/server/db/schema";
import { ConflictError, ForbiddenError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import { getJuryDesk, saveJuryScore, setResultsSchedule } from "@/server/services/jury";
import { freshDb, makeUser } from "../helpers";
import { AFTER, DURING, juryFixture } from "../jury-fixture";

const full = (n: number) => ({ "Eğlence": n, "Tema uyumu": n, "Görsel ve ses": n, "Teknik": n });

describe("AT-14 · Jüri başka jürinin puanını değiştiremez (FR-13.2)", () => {
  let db: Db; let f: Awaited<ReturnType<typeof juryFixture>>; let A: Actor; let B: Actor; let game: string;

  beforeAll(async () => {
    db = await freshDb();
    f = await juryFixture(db, "at14", { teamCount: 1, juryCount: 2 });
    [A, B] = f.jury as [Actor, Actor];
    game = f.teams[0]!.gameId;
    await saveJuryScore(db, A, game, { scores: full(8), feedback: "A'nın notu", submit: true }, DURING);
  });

  const rowOf = async (jury: Actor) => (await db.select().from(juryScores).where(eq(juryScores.juryId, jury.userId)))[0];

  it("B aynı oyunu puanlayınca kendi satırı açılır; A'nın puanı ve geri bildirimi değişmez", async () => {
    const before = await rowOf(A);
    await saveJuryScore(db, B, game, { scores: full(2), feedback: "B'nin notu", submit: false }, DURING);
    expect(await rowOf(A)).toEqual(before);
    expect((await rowOf(B))!.scores).toEqual(full(2));
  });

  it("girdiye başka jürinin kimliği ya da satır kimliği eklemek yok sayılır", async () => {
    const before = await rowOf(A);
    await saveJuryScore(db, B, game, { scores: full(3), feedback: "deneme", submit: false, juryId: A.userId, id: before!.id } as never, DURING);
    expect(await rowOf(A)).toEqual(before);
    expect((await db.select().from(juryScores)).length).toBe(2);
  });

  it("B masasında yalnızca kendi puanını görür, A'nınkini görmez", async () => {
    const desk = await getJuryDesk(db, B, game);
    expect(desk.mine!.scores).toEqual(full(3));
    expect(JSON.stringify(desk)).not.toContain("A'nın notu");
  });

  it("jüri olmayanlar puanlayamaz: organizatör, takım üyesi, başka etkinliğin jürisi", async () => {
    const other = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2026")))[0];
    const outsider = await loadActor(db, (await makeUser(db, "at14-dis@balikesir.edu.tr", other ? [{ role: "jury", eventId: other.id }] : [])).id);
    for (const x of [f.org, f.teams[0]!.member, outsider]) {
      await expect(saveJuryScore(db, x, game, { scores: full(10), feedback: "", submit: true }, DURING)).rejects.toBeInstanceOf(ForbiddenError);
    }
    expect((await rowOf(A))!.scores).toEqual(full(8));
  });

  it("sonuçlar açıklandıktan sonra jüri kendi puanını da değiştiremez", async () => {
    await setResultsSchedule(db, f.org, f.ev, { resultsRevealAt: "2027-03-23T09:00:00Z", votingClosesAt: "" }, DURING);
    await expect(saveJuryScore(db, A, game, { scores: full(1), feedback: "", submit: true }, AFTER)).rejects.toBeInstanceOf(ConflictError);
    expect((await rowOf(A))!.scores).toEqual(full(8));
  });
});
