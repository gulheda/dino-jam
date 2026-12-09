import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { events, jobs } from "@/server/db/schema";
import { ForbiddenError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import { enqueueJob } from "@/server/services/jobs";
import { requeueGithub } from "@/server/services/review";
import { freshDb, insertApplication, makeUser } from "../helpers";

const jobFor = async (db: Db, appId: string) =>
  db.select().from(jobs).where(sql`${jobs.payload}->>'applicationId' = ${appId}`);

describe("GitHub verisini yeniden sıraya alma (FR-04.3, AT-21)", () => {
  let db: Db; let ev: string; let org: Actor; let jury: Actor;
  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select().from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    org = await loadActor(db, (await makeUser(db, "rq@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    jury = await loadActor(db, (await makeUser(db, "rj@balikesir.edu.tr", [{ role: "jury", eventId: ev }])).id);
  });

  it("işi olmayanı sıraya alır, başarısızı ve ileri tarihliyi şimdiye çeker; bağlantısızı atlar", async () => {
    const now = new Date("2027-01-10T10:00:00Z");
    const noJob = await insertApplication(db, ev, { githubUrl: "https://github.com/yeni" });
    const failed = await insertApplication(db, ev, { githubUrl: "https://github.com/kotu" });
    const later = await insertApplication(db, ev, { githubUrl: "https://github.com/sonra" });
    const none = await insertApplication(db, ev, { githubUrl: null });
    await enqueueJob(db, "github.fetch", { applicationId: failed.id, login: "kotu" }, now);
    await db.update(jobs).set({ status: "failed", attempts: 5 }).where(sql`${jobs.payload}->>'applicationId' = ${failed.id}`);
    await enqueueJob(db, "github.fetch", { applicationId: later.id, login: "sonra" }, new Date(now.getTime() + 3600_000));

    expect(await requeueGithub(db, org, ev, now)).toBe(3);
    const [a] = await jobFor(db, noJob.id);
    expect(a).toMatchObject({ status: "pending", attempts: 0, payload: { login: "yeni" } });
    expect(a!.runAt.getTime()).toBe(now.getTime());
    const [b] = await jobFor(db, failed.id);
    expect(b).toMatchObject({ status: "pending", attempts: 0 });
    expect((await jobFor(db, later.id))[0]!.runAt.getTime()).toBe(now.getTime());
    expect(await jobFor(db, none.id)).toHaveLength(0);
    // ikinci çağrı yinelenen iş üretmez
    await requeueGithub(db, org, ev, now);
    expect(await jobFor(db, noJob.id)).toHaveLength(1);
  });

  it("yetkisiz kullanıcı yeniden sıraya alamaz", async () => {
    await expect(requeueGithub(db, jury, ev)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
