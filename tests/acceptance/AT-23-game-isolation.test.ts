import { readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it } from "vitest";
import config from "@/../next.config";
import { GamePlayer } from "@/components/games/GamePlayer";
import type { Db } from "@/server/db/client";
import { events } from "@/server/db/schema";
import { loadActor } from "@/server/services/auth";
import { getTeamGame, saveVersion } from "@/server/services/games";
import { commitTeams, myTeam, setSkill } from "@/server/services/teams";
import { memoryStore } from "@/server/storage";
import { servePlayAsset } from "@/server/play";
import { freshDb, makeUser } from "../helpers";

/**
 * AT-23 · HTML5 oyun ana sitenin çerez ve verilerine erişemez (FR-12.3).
 * Burada sunucu tarafı garantiler denetlenir; tarayıcıda kötü niyetli oyunla uçtan uca
 * deneme test raporunda (FEAT-10) kayıtlıdır.
 */
describe("AT-23 · HTML5 oyun izolasyonu", () => {
  let db: Db; let key: string;
  const store = memoryStore();
  const env = { playOrigin: "http://play.dinojam.test", appOrigin: "http://dinojam.test" };
  const evil = "<!doctype html><script>parent.postMessage(document.cookie,'*')</script>";

  beforeAll(async () => {
    db = await freshDb();
    const ev = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    const org = await loadActor(db, (await makeUser(db, "at23-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    const ps: Awaited<ReturnType<typeof loadActor>>[] = [];
    for (let i = 0; i < 3; i++) {
      const x = await loadActor(db, (await makeUser(db, `at23-p${i}@ogr.balikesir.edu.tr`, [{ role: "participant", eventId: ev }])).id);
      await setSkill(db, x, ev, x.userId, i === 0 ? "designer" : "developer");
      ps.push(x);
    }
    const p = ps[0]!;
    await commitTeams(db, org, ev, 1);
    const team = (await myTeam(db, p, ev))!.id;
    await saveVersion(db, p, team, { notes: "" }, { name: "kotu.html", bytes: new TextEncoder().encode(evil) }, new Date(), store);
    key = (await getTeamGame(db, p, team)).versions[0]!.playKey;
  });

  const get = (url: string, headers: Record<string, string> = {}) => new Request(url, { headers: { host: new URL(url).host, ...headers } });

  it("oyun dosyası CSP sandbox ile sunulur: allow-same-origin yok, yalnızca ana site çerçeveleyebilir", async () => {
    const res = await servePlayAsset(db, store, get(`${env.playOrigin}/oyna/${key}/index.html`), key, ["index.html"], env);
    expect(res.status).toBe(200);
    const csp = res.headers.get("content-security-policy")!;
    expect(csp).toMatch(/(^|;)\s*sandbox allow-scripts/);
    expect(csp).not.toContain("allow-same-origin");
    expect(csp).toContain(`frame-ancestors ${env.appOrigin}`);
    expect(res.headers.get("x-frame-options")).toBeNull();
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(await res.text()).toBe(evil);
  });

  it("oturum çerezi okunmaz ve hiç çerez yazılmaz: çerezli ve çerezsiz istek aynı yanıtı alır", async () => {
    const withCookie = await servePlayAsset(db, store, get(`${env.playOrigin}/oyna/${key}/index.html`, { cookie: "dj_session=gizli-oturum" }), key, ["index.html"], env);
    expect(withCookie.headers.get("set-cookie")).toBeNull();
    expect(withCookie.headers.get("vary") ?? "").not.toMatch(/cookie/i);
    expect(await withCookie.text()).toBe(evil);
    const src = readFileSync(path.join(process.cwd(), "src/server/play.ts"), "utf8");
    expect(src).not.toMatch(/currentSession|cookies\(|dj_session/);
  });

  it("ana alan adından istenirse, yanlış anahtar ya da güvensiz yol verilirse 404", async () => {
    expect((await servePlayAsset(db, store, get(`${env.appOrigin}/oyna/${key}/index.html`), key, ["index.html"], env)).status).toBe(404);
    expect((await servePlayAsset(db, store, get(`${env.playOrigin}/oyna/x/index.html`), "x", ["index.html"], env)).status).toBe(404);
    expect((await servePlayAsset(db, store, get(`${env.playOrigin}/oyna/${key}/a`), key, ["..", "etc", "passwd"], env)).status).toBe(404);
  });

  it("oynatıcı iframe'i ayrı origin'den, allow-same-origin olmadan yüklenir", () => {
    const html = renderToStaticMarkup(createElement(GamePlayer, { title: "Kötü oyun", src: `${env.playOrigin}/oyna/${key}/index.html`, autoStart: true }));
    const sandbox = /sandbox="([^"]*)"/.exec(html)![1]!.split(/\s+/);
    expect(sandbox).toContain("allow-scripts");
    expect(sandbox).not.toContain("allow-same-origin");
    expect(sandbox).not.toContain("allow-top-navigation");
    expect(sandbox).not.toContain("allow-popups-to-escape-sandbox");
    expect(html).toContain(`src="${env.playOrigin}/oyna/`);
    expect(html).toMatch(/referrerpolicy="no-referrer"/i);
  });

  it("genel X-Frame-Options: DENY /oyna yollarına uygulanmaz, diğer her yere uygulanır", async () => {
    const rules = await config.headers!();
    const deny = rules.filter((r) => r.headers.some((h) => h.key === "X-Frame-Options"));
    expect(deny).toHaveLength(1);
    const re = new RegExp(`^${deny[0]!.source}$`);
    expect(re.test("/panel")).toBe(true);
    expect(re.test("/")).toBe(true);
    expect(re.test("/oyunlar/abc")).toBe(true);
    expect(re.test("/oyna/anahtar/index.html")).toBe(false);
  });
});
