import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/server/db/client";
import { events, sessions } from "@/server/db/schema";
import { AuthError, LockedError } from "@/server/errors";
import { getSession, login, logout } from "@/server/services/auth";
import { freshDb, makeUser, TEST_PASSWORD } from "../helpers";

describe("giriş, oturum ve hız sınırı", () => {
  let db: Db;
  let eventId: string;
  beforeAll(async () => {
    db = await freshDb();
    [{ id: eventId }] = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027"))) as [{ id: string }];
    await makeUser(db, "oyuncu@ogr.balikesir.edu.tr", [{ role: "participant", eventId }]);
    await makeUser(db, "pasif@ogr.balikesir.edu.tr", [], { active: false });
    await makeUser(db, "kilit@ogr.balikesir.edu.tr");
  });

  it("doğru bilgilerle oturum açılır, oturumdan aktör ve roller okunur", async () => {
    const { token } = await login(db, { email: "Oyuncu@ogr.balikesir.edu.tr", password: TEST_PASSWORD });
    const s = await getSession(db, token);
    expect(s?.user.email).toBe("oyuncu@ogr.balikesir.edu.tr");
    expect(s?.actor.roles).toEqual([{ role: "participant", eventId }]);
    expect(s?.session.activeRole).toBe("participant");
    const [row] = await db.select().from(sessions).where(eq(sessions.userId, s!.user.id));
    expect(row!.tokenHash).not.toBe(token); // ham belirteç saklanmaz
  });

  it("yanlış şifre ve olmayan e-posta aynı genel hatayı verir", async () => {
    const a = await login(db, { email: "oyuncu@ogr.balikesir.edu.tr", password: "Yanlis12345" }).catch((e) => e);
    const b = await login(db, { email: "yok@ogr.balikesir.edu.tr", password: "Yanlis12345" }).catch((e) => e);
    expect(a).toBeInstanceOf(AuthError);
    expect(b).toBeInstanceOf(AuthError);
    expect(a.message).toBe(b.message);
  });

  it("pasif kullanıcı giriş yapamaz", async () => {
    await expect(login(db, { email: "pasif@ogr.balikesir.edu.tr", password: TEST_PASSWORD })).rejects.toBeInstanceOf(AuthError);
  });

  it("5 başarısız denemeden sonra doğru şifre de 15 dakika reddedilir", async () => {
    for (let i = 0; i < 5; i++) {
      await expect(login(db, { email: "kilit@ogr.balikesir.edu.tr", password: "Yanlis12345" })).rejects.toBeInstanceOf(AuthError);
    }
    await expect(login(db, { email: "kilit@ogr.balikesir.edu.tr", password: TEST_PASSWORD })).rejects.toBeInstanceOf(LockedError);
    const later = new Date(Date.now() + 16 * 60 * 1000);
    await expect(login(db, { email: "kilit@ogr.balikesir.edu.tr", password: TEST_PASSWORD }, later)).resolves.toHaveProperty("token");
  });

  it("çıkış ve süresi dolan oturum geçersizdir", async () => {
    const { token } = await login(db, { email: "oyuncu@ogr.balikesir.edu.tr", password: TEST_PASSWORD });
    expect(await getSession(db, token, new Date(Date.now() + 8 * 24 * 3600 * 1000))).toBeNull();
    await logout(db, token);
    expect(await getSession(db, token)).toBeNull();
  });
});
