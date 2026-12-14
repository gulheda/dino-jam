import { and, eq, inArray } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { applications, events } from "@/server/db/schema";
import { ConflictError } from "@/server/errors";
import { decide } from "@/server/services/admission";
import { loadActor } from "@/server/services/auth";
import { freshDb, insertApplication, makeUser } from "../helpers";

describe("AT-02 Son kontenjan için iki eş zamanlı kabul kotayı aşmaz", () => {
  let db: Db; let ev: string; let orgA: Actor; let orgB: Actor;
  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select().from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    await db.update(events).set({ quota: 2 }).where(eq(events.id, ev));
    orgA = await loadActor(db, (await makeUser(db, "k1@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    orgB = await loadActor(db, (await makeUser(db, "k2@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
  });

  const filled = async () => (await db.select().from(applications)
    .where(and(eq(applications.eventId, ev), inArray(applications.status, ["accepted", "confirmed"])))).length;

  it("iki organizatör son yeri aynı anda verirse yalnızca biri kazanır", async () => {
    const first = await insertApplication(db, ev);
    await decide(db, orgA, first.id, "accept", undefined, "Test gerekçesi");
    const [x, y] = [await insertApplication(db, ev), await insertApplication(db, ev)];
    const results = await Promise.allSettled([decide(db, orgA, x.id, "accept", undefined, "Test gerekçesi"), decide(db, orgB, y.id, "accept", undefined, "Test gerekçesi")]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(ConflictError);
    expect(await filled()).toBe(2);
  });

  it("onaylamış (confirmed) katılımcı da kontenjandan sayılır; dolu etkinliğe kabul 409", async () => {
    const z = await insertApplication(db, ev);
    await expect(decide(db, orgA, z.id, "accept", undefined, "Test gerekçesi")).rejects.toBeInstanceOf(ConflictError);
    const [row] = await db.select().from(applications).where(eq(applications.id, z.id));
    expect(row!.status).toBe("submitted");
  });

  it("on paralel kabul isteğinde doluluk kontenjanı geçmez", async () => {
    await db.update(events).set({ quota: 5 }).where(eq(events.id, ev));
    const apps = await Promise.all(Array.from({ length: 10 }, () => insertApplication(db, ev)));
    await Promise.allSettled(apps.map((a, i) => decide(db, i % 2 ? orgA : orgB, a.id, "accept", undefined, "Test gerekçesi")));
    expect(await filled()).toBe(5);
  });
});
