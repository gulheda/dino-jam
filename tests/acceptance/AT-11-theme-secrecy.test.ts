import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { auditLogs, events } from "@/server/db/schema";
import { ConflictError } from "@/server/errors";
import { listAdmissions } from "@/server/services/admission";
import { loadActor } from "@/server/services/auth";
import { getEventForEdit, listManagedEvents } from "@/server/services/event-admin";
import { getLandingData } from "@/server/services/events";
import { getJamState, setJamTheme } from "@/server/services/jam";
import { listCandidates } from "@/server/services/review";
import { freshDb, makeUser } from "../helpers";

const SECRET = "Kayıp Fosiller";
const leaks = (x: unknown) => JSON.stringify(x).includes(SECRET);

describe("AT-11 Tema açıklanmadan hiçbir yoldan okunamaz", () => {
  let db: Db; let ev: string; let org: Actor; let kid: Actor;
  const reveal = new Date("2027-03-20T10:00:00Z");
  const before = new Date(reveal.getTime() - 1000);

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    await db.update(events).set({ themeRevealAt: reveal, jamStartsAt: reveal, jamEndsAt: new Date(reveal.getTime() + 48 * 3600_000) }).where(eq(events.id, ev));
    org = await loadActor(db, (await makeUser(db, "t11-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    kid = await loadActor(db, (await makeUser(db, "t11-p@ogr.balikesir.edu.tr", [{ role: "participant", eventId: ev }])).id);
    await setJamTheme(db, org, ev, SECRET, before);
  });

  it("açıklanmadan önce: misafir, katılımcı ve organizatör durumu tema içermez", async () => {
    for (const a of [null, kid, org]) {
      const s = await getJamState(db, a, ev, before);
      expect(s.theme).toBeNull();
      expect(s.hasTheme).toBe(true);
      expect(s.phase).toBe("waiting");
      expect(leaks(s)).toBe(false);
    }
  });

  it("açıklanmadan önce: vitrin, editör, aday ve kabul servisleri tema içermez; denetim değeri yazmaz", async () => {
    expect(leaks(await getLandingData(db, before))).toBe(false);
    expect(leaks(await getEventForEdit(db, org, ev))).toBe(false);
    expect(leaks(await listManagedEvents(db, org))).toBe(false);
    expect(leaks(await listCandidates(db, org, ev))).toBe(false);
    expect(leaks(await listAdmissions(db, org, ev))).toBe(false);
    expect(leaks(await db.select().from(auditLogs).where(eq(auditLogs.action, "jam.theme_set")))).toBe(false);
  });

  it("kaynakta jamTheme yalnızca izinli dosyalarda geçer", () => {
    const allowed = new Set(["src/server/db/schema.ts", "src/server/db/seed.ts", "src/server/services/jam.ts", "src/server/services/event-admin.ts", "src/server/services/event-columns.ts"]);
    const found: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = path.join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(f) && readFileSync(p, "utf8").includes("jamTheme")) found.push(p.split(path.sep).join("/"));
      }
    };
    walk("src");
    expect(found.filter((f) => !allowed.has(f))).toEqual([]);
  });

  it("zamanı gelince herkese otomatik açılır; açıklandıktan sonra değiştirilemez", async () => {
    expect((await getJamState(db, null, ev, reveal)).theme).toBe(SECRET);
    const s = await getJamState(db, kid, ev, new Date(reveal.getTime() + 3600_000));
    expect(s).toMatchObject({ theme: SECRET, phase: "running" });
    await expect(setJamTheme(db, org, ev, "Başka tema", reveal)).rejects.toBeInstanceOf(ConflictError);
  });
});
