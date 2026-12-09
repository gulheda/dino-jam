import { desc } from "drizzle-orm";
import type { Db } from "../db/client";
import { emailOutbox } from "../db/schema";

/** Geliştirme posta kutusu (/dev/posta). Üretimde sayfa 404 döner; gerçek gönderim FEAT-04'te. */
export function listOutbox(db: Db, limit = 30) {
  return db.select().from(emailOutbox).orderBy(desc(emailOutbox.createdAt)).limit(limit);
}
