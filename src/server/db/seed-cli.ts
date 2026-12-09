import { getDb } from "./client";
import { seedIfEmpty } from "./seed";

const db = await getDb();
console.log((await seedIfEmpty(db)) ? "Örnek veri yüklendi." : "Veritabanı zaten dolu, atlandı.");
process.exit(0);
