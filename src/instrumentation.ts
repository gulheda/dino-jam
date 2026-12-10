/**
 * Sunucu açılışında dakikalık iş saati: planlı duyuru e-postaları, son tarih hatırlatmaları ve outbox teslimi
 * zamanında çalışsın diye (FR-14.1, FR-14.2). Testte ve JOB_TICKER=off iken kapalı.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV === "test" || process.env.JOB_TICKER === "off") return;
  const g = globalThis as typeof globalThis & { __dinoJobTicker?: ReturnType<typeof setInterval> };
  if (g.__dinoJobTicker) return;
  const { kickJobs } = await import("./server/jobs-runner");
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try { await kickJobs(); } finally { running = false; }
  };
  g.__dinoJobTicker = setInterval(tick, Number(process.env.JOB_TICKER_MS ?? 60_000));
  g.__dinoJobTicker.unref?.();
}
