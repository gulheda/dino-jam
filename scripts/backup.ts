/**
 * Yedek al (NFR-OPS.2). Kullanım: npm run backup [-- çıktı-klasörü]
 * - DATABASE_URL varsa: pg_dump (özel biçim) → <çıktı>/<zaman>/db.dump
 * - yoksa: PGlite veri klasörü → <çıktı>/<zaman>/db.tar.gz (sunucu kapalıyken çalıştır)
 * - dosya deposu (FILES_DIR) → <çıktı>/<zaman>/files.tar.gz
 */
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { dumpPglite } from "../src/server/ops/backup";

const root = path.resolve(process.argv[2] ?? "backups");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const out = path.join(root, stamp);
mkdirSync(out, { recursive: true, mode: 0o700 });

const url = process.env.DATABASE_URL;
if (url) {
  const r = spawnSync("pg_dump", ["--format=custom", "--no-owner", `--file=${path.join(out, "db.dump")}`, url], { stdio: "inherit" });
  if (r.status !== 0) { console.error("pg_dump başarısız."); process.exit(1); }
} else {
  const dataDir = process.env.PGLITE_DATA_DIR ?? path.join(process.cwd(), ".data", "pglite");
  writeFileSync(path.join(out, "db.tar.gz"), await dumpPglite(dataDir), { mode: 0o600 });
}

const filesDir = process.env.FILES_DIR ?? path.join(process.cwd(), ".data", "files");
if (existsSync(filesDir)) {
  const r = spawnSync("tar", ["-czf", path.join(out, "files.tar.gz"), "-C", filesDir, "."], { stdio: "inherit" });
  if (r.status !== 0) { console.error("Dosya deposu arşivlenemedi."); process.exit(1); }
  chmodSync(path.join(out, "files.tar.gz"), 0o600); // transkriptler kişisel veri içerir
}
console.log(`Yedek hazır: ${out}`);
process.exit(0);
