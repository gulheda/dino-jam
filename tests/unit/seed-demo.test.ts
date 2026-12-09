import { describe, expect, it } from "vitest";
import { can } from "@/server/auth/can";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, seedDemoUsers } from "@/server/db/seed-demo";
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
});
