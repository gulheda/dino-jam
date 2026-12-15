import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const migrationsFolder = path.join(process.cwd(), "drizzle");

/** Bellek içi (testler) veya dosya tabanlı PGlite. Migrasyonları uygular. */
export async function createPgliteDb(dataDir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  if (dataDir) mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  return db as unknown as Db;
}

export async function createPostgresDb(url: string): Promise<Db> {
  const { Pool } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const db = drizzle(new Pool({ connectionString: url, max: 10 }), { schema });
  await migrate(db, { migrationsFolder });
  return db as unknown as Db;
}

const globalForDb = globalThis as unknown as { __dinoDb?: Promise<Db>; __dinoMigrations?: number };

/** drizzle/meta/_journal.json içindeki migrasyon sayısı. */
function migrationCount() {
  try {
    const journal = JSON.parse(readFileSync(path.join(migrationsFolder, "meta", "_journal.json"), "utf8")) as { entries: unknown[] };
    return journal.entries.length;
  } catch {
    return 0;
  }
}

async function prepareLocal(db: Db) {
  const { seedIfEmpty, seedFormFields } = await import("./seed");
  await seedIfEmpty(db);
  await seedFormFields(db);
  if (process.env.NODE_ENV !== "production") {
    const { seedDemoUsers, seedArchiveDemo } = await import("./seed-demo");
    await seedDemoUsers(db);
    await seedArchiveDemo(db);
    const { seedMediaDemo } = await import("./seed-media");
    const { getStore } = await import("../storage");
    await seedMediaDemo(db, getStore());
    const { seedGameDetailsDemo } = await import("./seed-games");
    await seedGameDetailsDemo(db, getStore());
    const { seedProfilesDemo } = await import("./seed-profiles");
    await seedProfilesDemo(db);
    const { seedApplicationsDemo } = await import("./seed-applications");
    await seedApplicationsDemo(db, getStore());
    const { seedBudgetDemo } = await import("./seed-budget");
    await seedBudgetDemo(db);
  }
}

/** Uygulama genelinde tek bağlantı. DATABASE_URL yoksa .data/pglite + ilk açılışta örnek veri. */
export function getDb(): Promise<Db> {
  if (!globalForDb.__dinoDb) {
    globalForDb.__dinoMigrations = migrationCount();
    globalForDb.__dinoDb = (async () => {
      const url = process.env.DATABASE_URL;
      if (url) return createPostgresDb(url);
      const db = await createPgliteDb(process.env.PGLITE_DATA_DIR ?? path.join(process.cwd(), ".data", "pglite"));
      await prepareLocal(db);
      return db;
    })();
  } else if (process.env.NODE_ENV !== "production" && !process.env.DATABASE_URL) {
    // Geliştirmede sunucu açıkken yeni migrasyon eklendiyse yeniden başlatmadan uygula.
    const n = migrationCount();
    if (n !== globalForDb.__dinoMigrations) {
      globalForDb.__dinoMigrations = n;
      globalForDb.__dinoDb = globalForDb.__dinoDb.then(async (db) => {
        const { migrate } = await import("drizzle-orm/pglite/migrator");
        await migrate(db as unknown as Parameters<typeof migrate>[0], { migrationsFolder });
        await prepareLocal(db);
        return db;
      });
    }
  }
  // Başarısız açılış önbellekte kalmasın: sonraki istek yeniden dener (yoksa sunucu yeniden başlatılana dek her istek hata verir).
  const current = globalForDb.__dinoDb;
  current.catch(() => {
    if (globalForDb.__dinoDb === current) globalForDb.__dinoDb = undefined;
  });
  return current;
}
