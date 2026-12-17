import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { blobs } from "../db/schema";

/** Dosya deposu (ADR-0005). Anahtarlar sunucuda üretilir; kullanıcı girdisi içermez. */
export interface BlobStore {
  put(key: string, bytes: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  delete(key: string): Promise<void>;
}

const SAFE_KEY = /^[a-z0-9-]+\/[A-Za-z0-9_-]{20,}$/;
function assertKey(key: string) {
  if (!SAFE_KEY.test(key)) throw new Error("Geçersiz depolama anahtarı");
}

/** Testler için bellek içi depo. */
export function memoryStore(): BlobStore & { size(): number } {
  const map = new Map<string, Uint8Array>();
  return {
    async put(key, bytes) { assertKey(key); map.set(key, bytes.slice()); },
    async get(key) { return map.get(key)?.slice() ?? null; },
    async delete(key) { map.delete(key); },
    size: () => map.size,
  };
}

/** Yerel klasör deposu (geliştirme). Klasör web'den sunulmaz. */
export function localStore(root: string): BlobStore {
  const full = (key: string) => { assertKey(key); return path.join(root, key); };
  return {
    async put(key, bytes) {
      const p = full(key);
      await mkdir(path.dirname(p), { recursive: true });
      await writeFile(p, bytes, { flag: "wx", mode: 0o600 });
    },
    async get(key) {
      try { return new Uint8Array(await readFile(full(key))); } catch { return null; }
    },
    async delete(key) { await rm(full(key), { force: true }); },
  };
}

/**
 * Veritabanı deposu: kalıcı diski olmayan barındırma için (FILE_STORE=db). İçerik `blobs` tablosunda;
 * yerel depodaki gibi aynı anahtara ikinci yazım reddedilir.
 */
export function dbStore(getDb: () => Promise<Db>): BlobStore {
  return {
    async put(key, bytes) {
      assertKey(key);
      await (await getDb()).insert(blobs).values({ key, bytes });
    },
    async get(key) {
      assertKey(key);
      const [r] = await (await getDb()).select({ bytes: blobs.bytes }).from(blobs).where(eq(blobs.key, key));
      return r ? new Uint8Array(r.bytes) : null;
    },
    async delete(key) {
      assertKey(key);
      await (await getDb()).delete(blobs).where(eq(blobs.key, key));
    },
  };
}

const g = globalThis as unknown as { __dinoStore?: BlobStore };
export function getStore(): BlobStore {
  g.__dinoStore ??= process.env.FILE_STORE === "db"
    ? dbStore(async () => (await import("../db/client")).getDb())
    : localStore(process.env.FILES_DIR ?? path.join(process.cwd(), ".data", "files"));
  return g.__dinoStore;
}
