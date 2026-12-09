import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { eventThemes, events, users } from "@/server/db/schema";
import { ForbiddenError } from "@/server/errors";
import { getThemeById, publishThemeVersion } from "@/server/services/events";
import { freshDb } from "../helpers";

describe("AT-20 Yeni görsel tema eski etkinliğin temasını etkilemez", () => {
  let db: Db;
  let current: typeof events.$inferSelect;
  let archived: typeof events.$inferSelect;

  beforeAll(async () => {
    db = await freshDb();
    [current] = (await db.select().from(events).where(eq(events.slug, "dino-jam-2027"))) as [typeof events.$inferSelect];
    [archived] = (await db.select().from(events).where(eq(events.slug, "dino-jam-2025"))) as [typeof events.$inferSelect];
  });

  it("yeni sürüm yalnızca kendi etkinliğine bağlanır, arşiv teması aynen kalır", async () => {
    const before = await getThemeById(db, archived.currentThemeId!);
    const [user] = await db.insert(users).values({ email: "org@balikesir.edu.tr", fullName: "Organizatör" }).returning();
    const organizer: Actor = { userId: user!.id, roles: [{ role: "organizer", eventId: current.id }] };
    const v2 = await publishThemeVersion(db, organizer, current.id, { "color-accent-glow": "#FF00AA" });

    expect(v2.version).toBe(2);
    const [cur] = await db.select().from(events).where(eq(events.id, current.id));
    expect(cur!.currentThemeId).toBe(v2.id);

    const [arch] = await db.select().from(events).where(eq(events.id, archived.id));
    expect(arch!.currentThemeId).toBe(archived.currentThemeId);
    expect(await getThemeById(db, archived.currentThemeId!)).toEqual(before);

    const v1 = await db.select().from(eventThemes).where(eq(eventThemes.eventId, current.id));
    expect(v1.find((t) => t.version === 1)!.tokens).toEqual({ "color-accent-glow": "#8CFF3F" });
  });

  it("başka etkinliğin organizatörü tema yayımlayamaz", async () => {
    const other: Actor = { userId: crypto.randomUUID(), roles: [{ role: "organizer", eventId: current.id }] };
    await expect(publishThemeVersion(db, other, archived.id, { x: "y" })).rejects.toBeInstanceOf(ForbiddenError);
  });
});
