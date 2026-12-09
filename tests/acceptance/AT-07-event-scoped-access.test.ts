import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/server/db/client";
import { events, sessions } from "@/server/db/schema";
import { AuthError, ForbiddenError } from "@/server/errors";
import { listApplications } from "@/server/services/application";
import { getSession, login, switchRole } from "@/server/services/auth";
import { setUserActive } from "@/server/services/users";
import { freshDb, makeUser, TEST_PASSWORD } from "../helpers";

async function actorFor(db: Db, email: string) {
  const { token } = await login(db, { email, password: TEST_PASSWORD });
  return (await getSession(db, token))!;
}

describe("AT-07 Yetkisiz etkinliğin verilerine erişim reddedilir", () => {
  let db: Db;
  let e2027: string;
  let e2026: string;
  beforeAll(async () => {
    db = await freshDb();
    const all = await db.select({ id: events.id, slug: events.slug }).from(events);
    e2027 = all.find((e) => e.slug === "dino-jam-2027")!.id;
    e2026 = all.find((e) => e.slug === "dino-jam-2026")!.id;
    await makeUser(db, "org27@balikesir.edu.tr", [{ role: "organizer", eventId: e2027 }, { role: "jury", eventId: e2026 }]);
    await makeUser(db, "oyuncu@ogr.balikesir.edu.tr", [{ role: "participant", eventId: e2027 }]);
    await makeUser(db, "admin@balikesir.edu.tr", [{ role: "admin", eventId: null }]);
  });

  it("organizatör kendi etkinliğinin başvurularını görür, başka etkinliğinkini göremez", async () => {
    const { actor } = await actorFor(db, "org27@balikesir.edu.tr");
    await expect(listApplications(db, actor, e2027)).resolves.toBeInstanceOf(Array);
    await expect(listApplications(db, actor, e2026)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("katılımcı organizatör verisine erişemez; admin her etkinliği görür", async () => {
    const p = await actorFor(db, "oyuncu@ogr.balikesir.edu.tr");
    await expect(listApplications(db, p.actor, e2027)).rejects.toBeInstanceOf(ForbiddenError);
    const a = await actorFor(db, "admin@balikesir.edu.tr");
    await expect(listApplications(db, a.actor, e2026)).resolves.toBeInstanceOf(Array);
  });

  it("karakter seç yalnızca atanmış rollere geçer", async () => {
    const s = await actorFor(db, "org27@balikesir.edu.tr");
    await switchRole(db, s.actor, s.session.id, { eventId: e2026, role: "jury" });
    const [row] = await db.select().from(sessions).where(eq(sessions.id, s.session.id));
    expect(row!.activeRole).toBe("jury");
    await expect(switchRole(db, s.actor, s.session.id, { eventId: e2026, role: "organizer" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("yalnızca admin kullanıcı pasifleştirir; pasifleşen kullanıcının oturumları düşer", async () => {
    const org = await actorFor(db, "org27@balikesir.edu.tr");
    const p = await actorFor(db, "oyuncu@ogr.balikesir.edu.tr");
    await expect(setUserActive(db, org.actor, p.user.id, false)).rejects.toBeInstanceOf(ForbiddenError);
    const admin = await actorFor(db, "admin@balikesir.edu.tr");
    await setUserActive(db, admin.actor, p.user.id, false);
    expect(await db.select().from(sessions).where(eq(sessions.userId, p.user.id))).toHaveLength(0);
    await expect(login(db, { email: "oyuncu@ogr.balikesir.edu.tr", password: TEST_PASSWORD })).rejects.toBeInstanceOf(AuthError);
  });
});
