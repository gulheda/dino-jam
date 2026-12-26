import { and, asc, eq, lte } from "drizzle-orm";
import type { Db } from "../db/client";
import { githubSnapshots, jobs } from "../db/schema";
import type { GithubClient } from "./github";

type Conn = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];
const MAX_ATTEMPTS = 5;
/** Deneme sayısına göre bekleme (dakika). */
const BACKOFF_MIN = [1, 5, 15, 60];
const LEASE_MS = 5 * 60_000;

export function enqueueJob(db: Conn, type: string, payload: Record<string, string>, runAt = new Date()) {
  return db.insert(jobs).values({ type, payload, runAt });
}

/**
 * Vakti gelmiş işleri çalıştırır. Her iş önce kiralanır (run_at ileri alınır, koşullu UPDATE),
 * böylece iki çalıştırıcı aynı işi almaz. Hata asla dışarı sızmaz (AT-21).
 */
export async function runPendingJobs(db: Db, { github, now = new Date(), limit = 20 }: { github: GithubClient; now?: Date; limit?: number }) {
  const due = await db.select().from(jobs).where(and(eq(jobs.status, "pending"), lte(jobs.runAt, now))).orderBy(asc(jobs.runAt)).limit(limit);
  const out = { done: 0, retried: 0, failed: 0 };
  for (const job of due) {
    const [claimed] = await db.update(jobs).set({ runAt: new Date(now.getTime() + LEASE_MS), updatedAt: now })
      .where(and(eq(jobs.id, job.id), eq(jobs.status, "pending"), eq(jobs.runAt, job.runAt))).returning({ id: jobs.id });
    if (!claimed) continue;
    try {
      if (job.type === "github.fetch") {
        const p = await github.fetchProfile(job.payload.login!);
        const values = { login: p.login, publicRepos: p.publicRepos, contributionsLastYear: p.contributionsLastYear, activeDaysLastYear: p.activeDaysLastYear, accountCreatedAt: p.accountCreatedAt, topLanguages: p.topLanguages, fetchedAt: now };
        await db.insert(githubSnapshots).values({ applicationId: job.payload.applicationId!, ...values })
          .onConflictDoUpdate({ target: githubSnapshots.applicationId, set: values });
      } else throw new Error(`Bilinmeyen iş türü: ${job.type}`);
      await db.update(jobs).set({ status: "done", attempts: job.attempts + 1, lastError: null, updatedAt: now }).where(eq(jobs.id, job.id));
      out.done++;
    } catch (err) {
      const attempts = job.attempts + 1;
      const lastError = (err instanceof Error ? err.message : String(err)).slice(0, 300);
      if (attempts >= MAX_ATTEMPTS) {
        await db.update(jobs).set({ status: "failed", attempts, lastError, updatedAt: now }).where(eq(jobs.id, job.id));
        out.failed++;
      } else {
        const wait = BACKOFF_MIN[Math.min(attempts - 1, BACKOFF_MIN.length - 1)]! * 60_000;
        await db.update(jobs).set({ attempts, lastError, runAt: new Date(now.getTime() + wait), updatedAt: now }).where(eq(jobs.id, job.id));
        out.retried++;
      }
    }
  }
  return out;
}
