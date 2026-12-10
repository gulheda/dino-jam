import { eq } from "drizzle-orm";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { events } from "@/server/db/schema";
import { loadActor } from "@/server/services/auth";
import { updateEventSettings } from "@/server/services/event-settings";
import { finalizeGame, saveVersion } from "@/server/services/games";
import { commitTeams, myTeam, setSkill } from "@/server/services/teams";
import { memoryStore } from "@/server/storage";
import { makeUser } from "./helpers";

export const JAM_END = new Date("2027-03-22T10:00:00Z");
export const DURING = new Date("2027-03-21T10:00:00Z");
export const AFTER = new Date("2027-03-23T10:00:00Z");

/**
 * Jüri senaryosu: `teamCount` takım (3'er kişi), her takım bir HTML sürümünü kesinleştirir.
 * Takım başına 1 tasarımcı, 2 geliştirici.
 */
export async function juryFixture(db: Db, prefix: string, opts: { teamCount?: number; juryCount?: number; finalize?: number } = {}) {
  const teamCount = opts.teamCount ?? 3; const juryCount = opts.juryCount ?? 3; const finalize = opts.finalize ?? teamCount;
  const ev = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
  await db.update(events).set({ jamStartsAt: new Date("2027-03-20T10:00:00Z"), jamEndsAt: JAM_END }).where(eq(events.id, ev));
  const org = await loadActor(db, (await makeUser(db, `${prefix}-org@balikesir.edu.tr`, [{ role: "organizer", eventId: ev }])).id);
  const jury: Actor[] = [];
  for (let i = 0; i < juryCount; i++) jury.push(await loadActor(db, (await makeUser(db, `${prefix}-juri${i}@balikesir.edu.tr`, [{ role: "jury", eventId: ev }])).id));
  const players: Actor[] = [];
  for (let i = 0; i < teamCount * 3; i++) {
    const a = await loadActor(db, (await makeUser(db, `${prefix}-p${i}@ogr.balikesir.edu.tr`, [{ role: "participant", eventId: ev }])).id);
    await setSkill(db, a, ev, a.userId, i < teamCount ? "designer" : "developer");
    players.push(a);
  }
  // Tam 3 kişilik takımlar: her takıma bir tasarımcı düşer.
  await updateEventSettings(db, org, ev, "teams", { minSize: 3, maxSize: 3, minDesigners: 1 });
  await commitTeams(db, org, ev, 11);
  const store = memoryStore();
  const teams: { id: string; gameId: string; member: Actor }[] = [];
  for (const p of players.slice(0, teamCount)) {
    const t = (await myTeam(db, p, ev))!;
    const v = await saveVersion(db, p, t.id, { notes: "" }, { name: "index.html", bytes: new TextEncoder().encode(`<p>${t.name}`) }, DURING, store);
    if (teams.length < finalize) await finalizeGame(db, p, t.id, { versionId: v.id }, DURING);
    const { games } = await import("@/server/db/schema");
    const [g] = await db.select({ id: games.id }).from(games).where(eq(games.teamId, t.id));
    teams.push({ id: t.id, gameId: g!.id, member: p });
  }
  return { ev, org, jury, players, teams };
}
