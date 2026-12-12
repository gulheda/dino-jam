import { describe, expect, it } from "vitest";
import { can } from "@/server/auth/can";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, seedArchiveDemo, seedDemoUsers } from "@/server/db/seed-demo";
import { getArchivedEvent } from "@/server/services/archive";
import { getSession, login } from "@/server/services/auth";
import { freshDb } from "../helpers";

describe("demo hesaplar", () => {
  it("her rol için giriş yapılabilir, ikinci çağrı bir şey eklemez", async () => {
    const db = await freshDb();
    expect(await seedDemoUsers(db)).toBe(true);
    expect(await seedDemoUsers(db)).toBe(false);
    const { token } = await login(db, { email: DEMO_ACCOUNTS[0].email, password: DEMO_PASSWORD });
    const s = await getSession(db, token);
    expect(s && can(s.actor, "system.manage")).toBe(true);
    const jury = await login(db, { email: "juri@demo.dinojam.test", password: DEMO_PASSWORD });
    expect((await getSession(db, jury.token))?.roles).toHaveLength(2);
  });

  it("arşiv demosu: 2025 Hall of Fame dolu, ikinci çağrı bir şey eklemez, sentetik jüri giriş yapamaz", async () => {
    const db = await freshDb();
    expect(await seedArchiveDemo(db)).toBe(true);
    expect(await seedArchiveDemo(db)).toBe(false);
    const a = await getArchivedEvent(db, "dino-jam-2025");
    expect(a.stats).toMatchObject({ teams: 6, games: 6, publishedGames: 6 });
    expect(a.results!.podium.map((p) => p.place)).toEqual([1, 2, 3]);
    expect(a.results!.awards).toHaveLength(5);
    await expect(login(db, { email: "arsiv-juri1@demo.dinojam.test", password: DEMO_PASSWORD })).rejects.toThrow();
  });
});
