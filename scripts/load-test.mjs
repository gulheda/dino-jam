/**
 * Basit HTTP yük testi (NFR-PERF.1 eki). Kullanım:
 *   npm run load-test -- http://localhost:3000 100
 * Her yol için N eş zamanlı istek atar; hata oranı ve gecikme yüzdeliklerini yazar. Yalnızca okuma uçları.
 */
const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const n = Number(process.argv[3] ?? 100);
const paths = ["/", "/harita", "/oyunlar", "/arsiv", "/medya", "/api/medya", "/api/health"];

const pct = (xs, p) => xs[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))];
let failedTotal = 0;
let total = 0;
for (const p of paths) {
  const t0 = performance.now();
  const results = await Promise.all(Array.from({ length: n }, async () => {
    const s = performance.now();
    try {
      const r = await fetch(base + p, { redirect: "manual" });
      await r.arrayBuffer();
      return { ok: r.status < 500, ms: performance.now() - s, status: r.status };
    } catch {
      return { ok: false, ms: performance.now() - s, status: 0 };
    }
  }));
  const wall = performance.now() - t0;
  const ms = results.map((r) => r.ms).sort((a, b) => a - b);
  const failed = results.filter((r) => !r.ok).length;
  failedTotal += failed; total += n;
  console.log(`${p.padEnd(12)} ${n} istek · hata ${failed} · p50 ${pct(ms, 50).toFixed(0)} ms · p95 ${pct(ms, 95).toFixed(0)} ms · en çok ${ms.at(-1).toFixed(0)} ms · toplam ${wall.toFixed(0)} ms`);
}
const rate = (failedTotal / total) * 100;
console.log(`Toplam: ${total} istek, hata oranı %${rate.toFixed(2)} (hedef < %1)`);
process.exit(rate < 1 ? 0 : 1);
