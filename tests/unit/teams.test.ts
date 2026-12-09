import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { events, teamChanges } from "@/server/db/schema";
import { loadActor } from "@/server/services/auth";
import { ConflictError, ForbiddenError, ValidationError } from "@/server/errors";
import { commitTeams, listTeams, moveMember, myTeam, previewTeams, resetTeams, setSkill } from "@/server/services/teams";
import { freshDb, makeUser } from "../helpers";

describe("takım servisi (FR-10.1–10.3)", () => {
  let db: Db; let ev: string; let org: Actor; const ps: Actor[] = [];

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select().from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    org = await loadActor(db, (await makeUser(db, "tu-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    for (let i = 0; i < 7; i++) {
      const u = await makeUser(db, `tu-p${i}@ogr.balikesir.edu.tr`, [{ role: "participant", eventId: ev }]);
      ps.push(await loadActor(db, u.id));
    }
  });

  it("beceri: katılımcı kendisininkini seçer, başkasınınkini seçemez; geçersiz beceri reddedilir", async () => {
    for (const [i, p] of ps.entries()) await setSkill(db, p, ev, p.userId, i < 2 ? "designer" : i < 5 ? "developer" : "artist");
    await setSkill(db, ps[6]!, ev, ps[6]!.userId, "audio"); // güncelleme
    await expect(setSkill(db, ps[0]!, ev, ps[1]!.userId, "developer")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setSkill(db, ps[0]!, ev, ps[0]!.userId, "pilot")).rejects.toBeInstanceOf(ValidationError);
  });

  it("ön izleme yazmaz ve kayıtla aynıdır; ikinci kayıt 409; katılımcı oluşturamaz", async () => {
    const p = await previewTeams(db, org, ev, 77);
    expect(p.skills).toMatchObject({ designer: 2, developer: 3, artist: 1, audio: 1, none: 0 });
    expect((await listTeams(db, org, ev)).teams).toHaveLength(0);
    await expect(commitTeams(db, ps[0]!, ev, 77)).rejects.toBeInstanceOf(ForbiddenError);
    await commitTeams(db, org, ev, 77);
    const l = await listTeams(db, org, ev);
    expect(p.result.ok && p.result.teams.map((t) => [t.name, t.members.map((m) => m.userId).sort()])).toEqual(
      l.teams.map((t) => [t.name, t.members.map((m) => m.userId).sort()]));
    expect(l.history.filter((h) => h.action === "generated")).toHaveLength(7);
    await expect(commitTeams(db, org, ev, 1)).rejects.toBeInstanceOf(ConflictError);
  });

  it("taşıma: gerekçe zorunlu, dolu takıma 409, geri ekleme 'added' olarak yazılır", async () => {
    const l = await listTeams(db, org, ev);
    const [a, b] = l.teams;
    const mover = a!.members[0]!.userId;
    await expect(moveMember(db, org, ev, mover, b!.id, "kısa")).rejects.toBeInstanceOf(ValidationError);
    await moveMember(db, org, ev, mover, b!.id, "Rol dengesini düzeltmek için.");
    // b artık 4 ya da 5; 5'e doldur ve bir fazlasını dene
    let l2 = await listTeams(db, org, ev);
    while (l2.teams.find((t) => t.id === b!.id)!.members.length < 5) {
      const from = l2.teams.find((t) => t.id === a!.id)!.members[0]!.userId;
      await moveMember(db, org, ev, from, b!.id, "Dolu takım testi için taşındı.");
      l2 = await listTeams(db, org, ev);
    }
    const last = l2.teams.find((t) => t.id === a!.id)!.members[0]!.userId;
    await expect(moveMember(db, org, ev, last, b!.id, "Bu taşıma reddedilmeli.")).rejects.toBeInstanceOf(ConflictError);
    await moveMember(db, org, ev, last, null, "Geçici olarak çıkarıldı.");
    expect((await listTeams(db, org, ev)).unassigned.map((u) => u.userId)).toContain(last);
    await moveMember(db, org, ev, last, a!.id, "Geri döndü, takıma eklendi.");
    const h = await db.select().from(teamChanges).where(eq(teamChanges.userId, last));
    expect(h.map((x) => x.action)).toEqual(expect.arrayContaining(["generated", "removed", "added"]));
  });

  it("sıfırlama gerekçe ister; takımlar silinir, geçmiş kalır", async () => {
    await expect(resetTeams(db, org, ev, "")).rejects.toBeInstanceOf(ValidationError);
    await resetTeams(db, org, ev, "Yeni katılımcılar geldi, yeniden kurulacak.");
    expect((await listTeams(db, org, ev)).teams).toHaveLength(0);
    expect(await myTeam(db, ps[0]!, ev)).toBeNull();
    const h = (await listTeams(db, org, ev)).history;
    expect(h.some((x) => x.action === "reset")).toBe(true);
    expect(h.some((x) => x.action === "generated")).toBe(true);
  });
});
