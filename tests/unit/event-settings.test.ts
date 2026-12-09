import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { auditLogs, events } from "@/server/db/schema";
import { ConflictError, ForbiddenError, ValidationError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import { DEFAULT_SETTINGS, getEventSettings, updateEventSettings } from "@/server/services/event-settings";
import { freshDb, makeUser } from "../helpers";

describe("yapılandırma merkezi (FR-20.1)", () => {
  let db: Db;
  let ev27: string; let ev26: string; let ev25: string;
  let org: Actor;

  beforeAll(async () => {
    db = await freshDb();
    const evs = await db.select().from(events);
    ev27 = evs.find((e) => e.slug === "dino-jam-2027")!.id;
    ev26 = evs.find((e) => e.slug === "dino-jam-2026")!.id;
    ev25 = evs.find((e) => e.slug === "dino-jam-2025")!.id;
    org = await loadActor(db, (await makeUser(db, "org@balikesir.edu.tr", [{ role: "organizer", eventId: ev27 }, { role: "organizer", eventId: ev25 }])).id);
  });

  it("kayıt yoksa varsayılanlar döner", async () => {
    expect(await getEventSettings(db, ev27)).toEqual(DEFAULT_SETTINGS);
  });

  it("bir bölüm güncellenir, diğerleri varsayılanda kalır, denetim kaydı bölüm adıyla yazılır", async () => {
    await updateEventSettings(db, org, ev27, "teams", { minSize: 2, maxSize: 4 });
    const s = await getEventSettings(db, ev27);
    expect(s.teams).toEqual({ minSize: 2, maxSize: 4, minDesigners: 1 });
    expect(s.attendance).toEqual(DEFAULT_SETTINGS.attendance);
    const [log] = await db.select().from(auditLogs).where(eq(auditLogs.action, "event.settings_updated"));
    expect(log!.data).toEqual({ section: "teams" });
  });

  it("tutarsız değerler reddedilir", async () => {
    await expect(updateEventSettings(db, org, ev27, "teams", { minSize: 5, maxSize: 3 })).rejects.toBeInstanceOf(ValidationError);
    await expect(updateEventSettings(db, org, ev27, "attendance", { thresholdPercent: 140, qrTtlSeconds: 30 })).rejects.toBeInstanceOf(ValidationError);
    await expect(updateEventSettings(db, org, ev27, "olmayan" as never, {})).rejects.toBeInstanceOf(ValidationError);
  });

  it("AT-15: jüri kriter ağırlıkları toplamı 100 değilse kaydedilmez", async () => {
    await expect(updateEventSettings(db, org, ev27, "jury", { criteria: [{ name: "Eğlence", weight: 50 }, { name: "Tema", weight: 49 }] }))
      .rejects.toThrow(/toplamı 100/);
    await updateEventSettings(db, org, ev27, "jury", { criteria: [{ name: "Eğlence", weight: 60 }, { name: "Tema", weight: 40 }] });
    expect((await getEventSettings(db, ev27)).jury.criteria).toHaveLength(2);
  });

  it("başka etkinliğin ayarı 403, arşiv etkinliği salt okunur 409", async () => {
    await expect(updateEventSettings(db, org, ev26, "teams", { minSize: 2, maxSize: 4 })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(updateEventSettings(db, org, ev25, "teams", { minSize: 2, maxSize: 4 })).rejects.toBeInstanceOf(ConflictError);
  });
});
