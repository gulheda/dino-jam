import { getTableColumns } from "drizzle-orm";
import { events } from "../db/schema";

/**
 * Etkinlik satırının jam teması dışındaki tüm sütunları. Tema yalnızca services/jam.ts içinde,
 * açıklanma zamanı geldiyse SQL'de okunur (AT-11). Diğer servisler events'i bununla okur.
 */
const { jamTheme: _secret, ...rest } = getTableColumns(events);
export const eventColumns = rest;

/** Temasız etkinlik satırı tipi. */
export type EventRow = Omit<typeof events.$inferSelect, "jamTheme">;
