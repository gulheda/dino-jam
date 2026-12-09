import { getDb } from "./db/client";
import { httpGithubClient } from "./services/github";
import { runPendingJobs } from "./services/jobs";

/** Uygulama içinden kuyruğu bir kez işletir; hata asla çağırana sızmaz. */
export async function kickJobs() {
  try {
    return await runPendingJobs(await getDb(), { github: httpGithubClient() });
  } catch (err) {
    console.error("İş kuyruğu çalıştırılamadı", err instanceof Error ? err.name : "unknown");
    return null;
  }
}
