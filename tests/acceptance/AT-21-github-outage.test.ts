import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { events, githubSnapshots, jobs } from "@/server/db/schema";
import { submitApplication } from "@/server/services/application";
import { loadActor } from "@/server/services/auth";
import type { GithubClient } from "@/server/services/github";
import { runPendingJobs } from "@/server/services/jobs";
import { getCandidate, listCandidates, saveReview } from "@/server/services/review";
import { memoryStore } from "@/server/storage";
import { applicationForm, freshDb, makeUser, pdfBytes } from "../helpers";

const down: GithubClient = { fetchProfile: async () => { throw new Error("connect ETIMEDOUT api.github.com"); } };
const up: GithubClient = {
  fetchProfile: async (login) => ({ login, publicRepos: 12, contributionsLastYear: 340, activeDaysLastYear: 120, accountCreatedAt: new Date("2021-03-01"), topLanguages: ["C#", "GDScript"] }),
};

describe("AT-21 GitHub API kesintisinde başvuru ve değerlendirme çalışmaya devam eder", () => {
  let db: Db; let eventId: string; let org: Actor; let appId: string;
  const t0 = new Date();
  const at = (min: number) => new Date(t0.getTime() + min * 60_000);

  beforeAll(async () => {
    db = await freshDb();
    eventId = (await db.select().from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    org = await loadActor(db, (await makeUser(db, "org@balikesir.edu.tr", [{ role: "organizer", eventId }])).id);
  });

  it("GitHub kapalıyken başvuru alınır ve GitHub işi kuyruğa girer", async () => {
    const res = await submitApplication(db, applicationForm(eventId, { githubUrl: "https://github.com/dino-dev" }), {
      store: memoryStore(), transcript: { name: "t.pdf", bytes: pdfBytes() }, now: t0,
    });
    appId = res.id;
    const [job] = await db.select().from(jobs);
    expect(job).toMatchObject({ type: "github.fetch", status: "pending", payload: { applicationId: appId, login: "dino-dev" } });
  });

  it("iş başarısız olur ama düşmez; hata kaydedilir ve geri çekilmeyle yeniden planlanır", async () => {
    const r = await runPendingJobs(db, { github: down, now: t0 });
    expect(r).toEqual({ done: 0, retried: 1, failed: 0 });
    const [job] = await db.select().from(jobs);
    expect(job!.attempts).toBe(1);
    expect(job!.lastError).toMatch(/ETIMEDOUT/);
    expect(job!.runAt.getTime()).toBeGreaterThan(t0.getTime());
    expect(await runPendingJobs(db, { github: down, now: t0 })).toEqual({ done: 0, retried: 0, failed: 0 }); // vakti gelmedi
  });

  it("değerlendirme ve sıralama GitHub verisi olmadan çalışır", async () => {
    await saveReview(db, org, appId, { scores: { "Motivasyon": 8, "Deneyim ve portfolyo": 6, "Akademik durum": 7 } });
    const [c] = await listCandidates(db, org, eventId);
    expect(c!.github).toBeNull();
    expect(c!.githubState).toBe("retrying");
    expect(c!.score).toBe(71);
    expect((await getCandidate(db, org, appId)).github).toBeNull();
  });

  it("GitHub geri gelince veri dolar", async () => {
    expect(await runPendingJobs(db, { github: up, now: at(2) })).toEqual({ done: 1, retried: 0, failed: 0 });
    const [snap] = await db.select().from(githubSnapshots);
    expect(snap).toMatchObject({ login: "dino-dev", publicRepos: 12, contributionsLastYear: 340, activeDaysLastYear: 120 });
    expect((await listCandidates(db, org, eventId))[0]!.githubState).toBe("ok");
  });

  it("5 başarısız denemeden sonra iş 'failed' olur ve tekrar denenmez", async () => {
    await db.insert(jobs).values({ type: "github.fetch", payload: { applicationId: appId, login: "x-user" }, runAt: t0 });
    let failed = 0;
    for (let i = 0; i < 6; i++) failed += (await runPendingJobs(db, { github: down, now: at(1000 * (i + 1)) })).failed;
    expect(failed).toBe(1);
    const [job] = await db.select().from(jobs).where(eq(jobs.status, "failed"));
    expect(job!.attempts).toBe(5);
  });

  it("geçersiz GitHub kullanıcı adı için iş kuyruğa girmez", async () => {
    const before = (await db.select().from(jobs)).length;
    await submitApplication(db, applicationForm(eventId, { studentNo: "202077777", githubUrl: "" }), {
      store: memoryStore(), transcript: { name: "t.pdf", bytes: pdfBytes() },
    });
    expect((await db.select().from(jobs)).length).toBe(before);
  });
});
