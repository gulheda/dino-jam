import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { applications, emailOutbox, events } from "@/server/db/schema";
import { decide, deliverOutbox, retryEmail, type MailTransport } from "@/server/services/admission";
import { loadActor } from "@/server/services/auth";
import { freshDb, insertApplication, makeUser } from "../helpers";

const down: MailTransport = { send: async () => { throw new Error("SMTP 421 geçici hata"); } };
const sentTo: string[] = [];
const up: MailTransport = { send: async (m) => { sentTo.push(m.to); } };

describe("AT-04 E-posta hatasında kabul kaydı korunur ve tekrar gönderilir", () => {
  let db: Db; let ev: string; let org: Actor; let appId: string; let email: string;
  const t0 = new Date("2027-01-15T09:00:00Z");
  const at = (min: number) => new Date(t0.getTime() + min * 60_000);
  const mail = async () => (await db.select().from(emailOutbox).where(eq(emailOutbox.applicationId, appId)))
    .find((m) => m.template === "application_accepted")!;

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select().from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    org = await loadActor(db, (await makeUser(db, "ao@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    const app = await insertApplication(db, ev);
    appId = app.id; email = app.email;
    await decide(db, org, appId, "accept", t0, "Test gerekçesi");
  });

  it("SMTP kapalıyken kabul geri alınmaz; e-posta hata ile yeniden planlanır", async () => {
    const r = await deliverOutbox(db, { transport: down, now: t0 });
    expect(r.retried).toBeGreaterThanOrEqual(1);
    const [app] = await db.select().from(applications).where(eq(applications.id, appId));
    expect(app!.status).toBe("accepted");
    expect(app!.userId).not.toBeNull();
    const m = await mail();
    expect(m).toMatchObject({ status: "pending", attempts: 1, lastError: "SMTP 421 geçici hata" });
    expect(m.runAt.getTime()).toBe(at(1).getTime());
  });

  it("vakti gelmeden yeniden denenmez; 5 denemede 'failed' olur", async () => {
    expect((await deliverOutbox(db, { transport: down, now: at(0.5) })).retried).toBe(0);
    for (const m of [1, 6, 21, 81]) await deliverOutbox(db, { transport: down, now: at(m) });
    expect(await mail()).toMatchObject({ status: "failed", attempts: 5 });
    expect((await db.select().from(applications).where(eq(applications.id, appId)))[0]!.status).toBe("accepted");
  });

  it("organizatör yeniden gönderir; SMTP dönünce e-posta gider", async () => {
    const m = await mail();
    const other = await loadActor(db, (await makeUser(db, "x@balikesir.edu.tr", [{ role: "jury", eventId: ev }])).id);
    await expect(retryEmail(db, other, m.id)).rejects.toThrow();
    await retryEmail(db, org, m.id, at(100));
    expect(await mail()).toMatchObject({ status: "pending", attempts: 0 });
    await deliverOutbox(db, { transport: up, now: at(100) });
    const sent = await mail();
    expect(sent.status).toBe("sent");
    expect(sent.sentAt).not.toBeNull();
    expect(sentTo).toContain(email);
  });
});
