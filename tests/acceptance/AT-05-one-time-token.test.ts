import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/server/db/client";
import { emailOutbox, events, users } from "@/server/db/schema";
import { InvalidTokenError, ValidationError } from "@/server/errors";
import { decide } from "@/server/services/admission";
import { consumeOneTimeToken, getSession, issueOneTimeToken, loadActor, login } from "@/server/services/auth";
import { freshDb, insertApplication, makeUser } from "../helpers";

describe("AT-05 Geçici kimlik bilgisi ikinci kez kullanılamaz", () => {
  let db: Db;
  let userId: string;
  beforeAll(async () => {
    db = await freshDb();
    ({ id: userId } = await makeUser(db, "kabul@ogr.balikesir.edu.tr", [], { mustChange: true }));
  });

  it("aktivasyon bağlantısı bir kez çalışır, ikinci kullanım reddedilir", async () => {
    const raw = await issueOneTimeToken(db, userId, "activation", 60 * 60 * 1000);
    const { token } = await consumeOneTimeToken(db, raw, "activation", { password: "YeniSifre2027", confirm: "YeniSifre2027" });
    expect((await getSession(db, token))?.user.id).toBe(userId);
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    expect(u!.mustChangePassword).toBe(false);

    await expect(consumeOneTimeToken(db, raw, "activation", { password: "BaskaSifre2027", confirm: "BaskaSifre2027" }))
      .rejects.toBeInstanceOf(InvalidTokenError);
    // ikinci deneme şifreyi değiştirmemiş olmalı
    await expect(login(db, { email: "kabul@ogr.balikesir.edu.tr", password: "YeniSifre2027" })).resolves.toHaveProperty("token");
  });

  it("eş zamanlı iki kullanımdan yalnızca biri kazanır", async () => {
    const raw = await issueOneTimeToken(db, userId, "password_reset", 60 * 60 * 1000);
    const results = await Promise.allSettled([
      consumeOneTimeToken(db, raw, "password_reset", { password: "Eszaman2027a", confirm: "Eszaman2027a" }),
      consumeOneTimeToken(db, raw, "password_reset", { password: "Eszaman2027b", confirm: "Eszaman2027b" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected" && r.reason instanceof InvalidTokenError)).toHaveLength(1);
  });

  it("süresi dolmuş veya amacı farklı belirteç reddedilir", async () => {
    const expired = await issueOneTimeToken(db, userId, "activation", 60 * 1000);
    await expect(consumeOneTimeToken(db, expired, "activation", { password: "Sure2027test", confirm: "Sure2027test" }, new Date(Date.now() + 2 * 60 * 1000)))
      .rejects.toBeInstanceOf(InvalidTokenError);
    const reset = await issueOneTimeToken(db, userId, "password_reset", 60 * 60 * 1000);
    await expect(consumeOneTimeToken(db, reset, "activation", { password: "Amac2027test", confirm: "Amac2027test" }))
      .rejects.toBeInstanceOf(InvalidTokenError);
  });

  it("geçersiz yeni şifre belirteci harcamaz", async () => {
    const raw = await issueOneTimeToken(db, userId, "activation", 60 * 60 * 1000);
    await expect(consumeOneTimeToken(db, raw, "activation", { password: "kisa", confirm: "kisa" })).rejects.toBeInstanceOf(ValidationError);
    await expect(consumeOneTimeToken(db, raw, "activation", { password: "Gecerli2027x", confirm: "Gecerli2027x" })).resolves.toHaveProperty("token");
  });

  it("kabulde üretilen aktivasyon bağlantısı: kabulden önce giriş yok, bir kez şifre belirler, ikinci kez çalışmaz (FR-05.2, 05.5)", async () => {
    const ev = (await db.select().from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    const org = await loadActor(db, (await makeUser(db, "kabul.org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    const app = await insertApplication(db, ev, { email: "kabul.yeni@ogr.balikesir.edu.tr" });
    await decide(db, org, app.id, "accept", undefined, "Test gerekçesi");
    await expect(login(db, { email: "kabul.yeni@ogr.balikesir.edu.tr", password: "Herhangi2027" })).rejects.toThrow();
    const [m] = await db.select().from(emailOutbox).where(eq(emailOutbox.applicationId, app.id));
    const raw = new URLSearchParams(m!.payload.activation!.split("?")[1]).get("t")!;
    const pw = { password: "KabulSifre2027", confirm: "KabulSifre2027" };
    await expect(consumeOneTimeToken(db, raw, "activation", pw)).resolves.toHaveProperty("token");
    await expect(consumeOneTimeToken(db, raw, "activation", pw)).rejects.toBeInstanceOf(InvalidTokenError);
    await expect(login(db, { email: "kabul.yeni@ogr.balikesir.edu.tr", password: "KabulSifre2027" })).resolves.toMatchObject({ mustChangePassword: false });
  });
});
