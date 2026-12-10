import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { emailOutbox, emailTemplates } from "../db/schema";
import { renderMail } from "@/lib/mail-templates";

/** Geliştirme posta kutusu (/dev/posta). Üretimde sayfa 404 döner. */
export async function listOutbox(db: Db, limit = 30) {
  const rows = await db.select().from(emailOutbox).orderBy(desc(emailOutbox.createdAt)).limit(limit);
  return Promise.all(rows.map(async (m) => ({ ...m, rendered: await renderOutbox(db, m) })));
}

/** Outbox satırını etkinliğin şablonuyla (yoksa varsayılanla) metne çevirir (FR-14.2). */
export async function renderOutbox(db: Db, m: { eventId: string | null; template: string; payload: Record<string, string> }) {
  const [o] = m.eventId
    ? await db.select({ subject: emailTemplates.subject, body: emailTemplates.body }).from(emailTemplates).where(and(eq(emailTemplates.eventId, m.eventId), eq(emailTemplates.key, m.template)))
    : [];
  return renderMail(m.template, m.payload, o ?? null);
}
