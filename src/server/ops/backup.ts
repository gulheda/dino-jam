import { existsSync, readdirSync } from "node:fs";

/**
 * PGlite yedeği (NFR-OPS.2): veri klasörünün tutarlı tar.gz dökümü. Sunucu kapalıyken alınır
 * (PGlite tek süreçlidir). Postgres canlı ortamda `pg_dump` kullanılır; bkz. docs/deployment.md.
 */
export async function dumpPglite(dataDir: string): Promise<Uint8Array> {
  if (!existsSync(dataDir)) throw new Error(`Veri klasörü yok: ${dataDir}`);
  const { PGlite } = await import("@electric-sql/pglite");
  const client = new PGlite(dataDir);
  await client.waitReady;
  try {
    const blob = await client.dumpDataDir("gzip");
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    await client.close();
  }
}

/** Yedeği boş (ya da olmayan) bir klasöre açar. Dolu klasörün üzerine yazmaz. */
export async function restorePglite(archive: Uint8Array, dataDir: string) {
  if (existsSync(dataDir) && readdirSync(dataDir).length > 0) throw new Error(`Hedef klasör boş değil: ${dataDir}. Üzerine yazılmaz; boş bir klasör ver.`);
  const { PGlite } = await import("@electric-sql/pglite");
  const client = new PGlite(dataDir, { loadDataDir: new Blob([archive.slice()]) });
  await client.waitReady;
  await client.close();
}
