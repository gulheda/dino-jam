/**
 * Yedeği geri yükle (NFR-OPS.2). Kullanım: npm run restore -- <yedek-klasörü>
 * Hedefler boş olmalı (PGLITE_DATA_DIR ve FILES_DIR); üzerine yazılmaz. Postgres için:
 *   pg_restore --clean --no-owner --dbname "$DATABASE_URL" <yedek>/db.dump
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { restorePglite } from "../src/server/ops/backup";

const dir = process.argv[2];
if (!dir) { console.error("Yedek klasörünü ver: npm run restore -- backups/<zaman>"); process.exit(1); }
if (process.env.DATABASE_URL) { console.error("DATABASE_URL tanımlı: Postgres için pg_restore kullan (docs/deployment.md)."); process.exit(1); }

const dataDir = process.env.PGLITE_DATA_DIR ?? path.join(process.cwd(), ".data", "pglite");
try {
  await restorePglite(new Uint8Array(readFileSync(path.join(dir, "db.tar.gz"))), dataDir);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}

const archive = path.join(dir, "files.tar.gz");
if (existsSync(archive)) {
  const filesDir = process.env.FILES_DIR ?? path.join(process.cwd(), ".data", "files");
  if (existsSync(filesDir) && readdirSync(filesDir).length > 0) { console.error(`Dosya klasörü boş değil: ${filesDir}`); process.exit(1); }
  mkdirSync(filesDir, { recursive: true, mode: 0o700 });
  const r = spawnSync("tar", ["-xzf", archive, "-C", filesDir], { stdio: "inherit" });
  if (r.status !== 0) process.exit(1);
}
console.log(`Geri yüklendi: ${dataDir}`);
process.exit(0);
