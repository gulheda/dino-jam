/**
 * Demo verisi (NFR-OPS.2: her rol için demo hesap, 3 örnek etkinlik). Kullanım: npm run db:demo -- --yes
 * Üretimde yalnızca ALLOW_DEMO=1 ile çalışır: demo hesapların parolası belgelerde açıktır,
 * gerçek veri tutan bir kuruluma eklenmemelidir.
 */
import { getDb } from "../src/server/db/client";
import { seedFormFields, seedIfEmpty } from "../src/server/db/seed";
import { seedApplicationsDemo } from "../src/server/db/seed-applications";
import { seedBudgetDemo } from "../src/server/db/seed-budget";
import { seedProfilesDemo } from "../src/server/db/seed-profiles";
import { seedGameDetailsDemo } from "../src/server/db/seed-games";
import { seedArchiveDemo, seedDemoUsers } from "../src/server/db/seed-demo";
import { seedMediaDemo } from "../src/server/db/seed-media";
import { seedProgramDemo } from "../src/server/db/seed-program";
import { seedTrainingDemo } from "../src/server/db/seed-training";
import { getStore } from "../src/server/storage";

if (!process.argv.includes("--yes")) { console.error("Onay için --yes ekle: npm run db:demo -- --yes"); process.exit(1); }
if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO !== "1") { console.error("Üretimde demo verisi için ALLOW_DEMO=1 gerekli."); process.exit(1); }

const db = await getDb();
const steps: [string, () => Promise<boolean>][] = [
  ["Örnek etkinlikler", () => seedIfEmpty(db)],
  ["Başvuru formu alanları", async () => { await seedFormFields(db); return true; }],
  ["Demo hesaplar", () => seedDemoUsers(db)],
  ["Arşiv (2025) Hall of Fame", () => seedArchiveDemo(db)],
  ["Medya duvarı", () => seedMediaDemo(db, getStore())],
  ["Sponsor ve bütçe", () => seedBudgetDemo(db)],
  ["Oyun künyeleri, kapaklar ve ekip görevleri", () => seedGameDetailsDemo(db, getStore())],
  ["Etkinlik bilgisi ve ekip profilleri", () => seedProfilesDemo(db)],
  ["2027 programı (Teknokent kamp + GameJam yapısı)", () => seedProgramDemo(db)],
  ["2026 eğitim kampı (katılımcı, oturum, yoklama, hakediş)", () => seedTrainingDemo(db)],
  ["Aday başvuruları (sentetik)", () => seedApplicationsDemo(db, getStore())],
];
for (const [label, run] of steps) console.log(`${label}: ${(await run()) ? "eklendi" : "zaten var, atlandı"}`);
process.exit(0);
