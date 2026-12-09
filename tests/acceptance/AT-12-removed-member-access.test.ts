import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { auditLogs, events, teamChanges } from "@/server/db/schema";
import { loadActor } from "@/server/services/auth";
import { ForbiddenError, ValidationError } from "@/server/errors";
import { commitTeams, getTeamSpace, moveMember, myTeam, setSkill } from "@/server/services/teams";
import { freshDb, makeUser } from "../helpers";

describe("AT-12 Takımdan ayrılan üyenin yetkisi kalkar", () => {
  let db: Db; let ev: string; let org: Actor; const ps: Actor[] = [];

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select().from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    org = await loadActor(db, (await makeUser(db, "t12-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    for (let i = 0; i < 6; i++) {
      const u = await makeUser(db, `t12-p${i}@ogr.balikesir.edu.tr`, [{ role: "participant", eventId: ev }]);
      const a = await loadActor(db, u.id);
      await setSkill(db, a, ev, u.id, i < 2 ? "designer" : "developer");
      ps.push(a);
    }
    await commitTeams(db, org, ev, 9);
  });

  it("üye takım alanını görür; çıkarıldıktan sonraki ilk istekte 403 alır", async () => {
    const me = ps[0]!;
    const mine = await myTeam(db, me, ev);
    expect(mine).not.toBeNull();
    const space = await getTeamSpace(db, me, mine!.id);
    expect(space.members.some((m) => m.userId === me.userId)).toBe(true);

    await expect(moveMember(db, org, ev, me.userId, null, "")).rejects.toBeInstanceOf(ValidationError);
    await moveMember(db, org, ev, me.userId, null, "Kampı bıraktı, takımdan çıkarıldı.");

    await expect(getTeamSpace(db, me, mine!.id)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await myTeam(db, me, ev)).toBeNull();

    const hist = await db.select().from(teamChanges).where(eq(teamChanges.userId, me.userId));
    expect(hist.find((h) => h.action === "removed")).toMatchObject({ fromTeam: mine!.name, toTeam: null, reason: "Kampı bıraktı, takımdan çıkarıldı." });
    const audit = await db.select().from(auditLogs).where(eq(auditLogs.action, "team.member_moved"));
    expect(audit).toHaveLength(1);
  });

  it("başka takımın üyesi o takımın alanına giremez", async () => {
    const a = await myTeam(db, ps[1]!, ev);
    const other = (await Promise.all(ps.slice(2).map((p) => myTeam(db, p, ev)))).find((t) => t && t.id !== a!.id);
    await expect(getTeamSpace(db, ps[1]!, other!.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getTeamSpace(db, org, other!.id)).resolves.toBeTruthy();
  });
});
