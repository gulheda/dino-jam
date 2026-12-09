import { count, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { events, teamChanges, teamMembers, teams } from "@/server/db/schema";
import { loadActor } from "@/server/services/auth";
import { ValidationError } from "@/server/errors";
import { commitTeams, previewTeams, setSkill } from "@/server/services/teams";
import { freshDb, makeUser } from "../helpers";

describe("AT-10 Tasarımcı yetersizse takım üretilmez ve nedeni açıklanır", () => {
  let db: Db; let ev: string; let org: Actor;

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select().from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    org = await loadActor(db, (await makeUser(db, "t10-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    for (let i = 0; i < 10; i++) {
      const u = await makeUser(db, `t10-p${i}@ogr.balikesir.edu.tr`, [{ role: "participant", eventId: ev }]);
      await setSkill(db, org, ev, u.id, i === 0 ? "designer" : "developer");
    }
  });

  it("ön izleme nedeni gösterir; kaydetme ValidationError verir ve hiçbir satır yazılmaz", async () => {
    const p = await previewTeams(db, org, ev, 5);
    expect(p.result.ok).toBe(false);
    if (!p.result.ok) expect(p.result.reason).toContain("2 takım için en az 2 tasarımcı gerekir; şu an 1 tasarımcı var");
    const err = await commitTeams(db, org, ev, 5).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as Error).message).toContain("en az 2 tasarımcı");
    for (const t of [teams, teamMembers, teamChanges]) {
      const [r] = await db.select({ n: count() }).from(t);
      expect(r!.n).toBe(0);
    }
  });
});
