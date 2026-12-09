import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/server/db/client";
import { applications, auditLogs, events } from "@/server/db/schema";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import { getTranscript, submitApplication } from "@/server/services/application";
import { memoryStore } from "@/server/storage";
import { applicationForm, freshDb, makeUser, pdfBytes } from "../helpers";

describe("AT-06 Başkasının transkriptine erişim reddedilir (403)", () => {
  let db: Db;
  const store = memoryStore();
  let fileId: string;
  let ev27: string;
  let ev26: string;
  const pdf = pdfBytes("1 0 obj << /Title (gizli-not) >> endobj");

  beforeAll(async () => {
    db = await freshDb();
    const evs = await db.select().from(events);
    ev27 = evs.find((e) => e.slug === "dino-jam-2027")!.id;
    ev26 = evs.find((e) => e.slug === "dino-jam-2026")!.id;
    const res = await submitApplication(db, applicationForm(ev27), { store, transcript: { name: "t.pdf", bytes: pdf } });
    const [app] = await db.select().from(applications).where(eq(applications.id, res.id));
    fileId = app!.transcriptFileId!;
  });

  const actorFor = async (email: string, roles: Parameters<typeof makeUser>[2]) => loadActor(db, (await makeUser(db, email, roles)).id);

  it("etkinliğin organizatörü indirir, denetim kaydı yazılır", async () => {
    const org = await actorFor("org27@balikesir.edu.tr", [{ role: "organizer", eventId: ev27 }]);
    const file = await getTranscript(db, store, org, fileId);
    expect(Buffer.from(file.bytes).equals(Buffer.from(pdf))).toBe(true);
    const logs = await db.select().from(auditLogs).where(and(eq(auditLogs.action, "file.transcript_downloaded"), eq(auditLogs.actorId, org.userId)));
    expect(logs).toHaveLength(1);
  });

  it("başka etkinliğin organizatörü 403", async () => {
    const org = await actorFor("org26@balikesir.edu.tr", [{ role: "organizer", eventId: ev26 }]);
    await expect(getTranscript(db, store, org, fileId)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("aynı etkinlikteki katılımcı, jüri ve eğitmen 403", async () => {
    for (const role of ["participant", "jury", "instructor"] as const) {
      const a = await actorFor(`${role}@ogr.balikesir.edu.tr`, [{ role, eventId: ev27 }]);
      await expect(getTranscript(db, store, a, fileId)).rejects.toBeInstanceOf(ForbiddenError);
    }
  });

  it("başvurunun sahibi kendi transkriptini indirir, admin de indirir", async () => {
    const owner = await makeUser(db, "sahip@ogr.balikesir.edu.tr");
    await db.update(applications).set({ userId: owner.id }).where(eq(applications.transcriptFileId, fileId));
    await expect(getTranscript(db, store, await loadActor(db, owner.id), fileId)).resolves.toBeTruthy();
    const admin = await actorFor("admin@balikesir.edu.tr", [{ role: "admin", eventId: null }]);
    await expect(getTranscript(db, store, admin, fileId)).resolves.toBeTruthy();
  });

  it("var olmayan dosya 404", async () => {
    const admin = await actorFor("admin2@balikesir.edu.tr", [{ role: "admin", eventId: null }]);
    await expect(getTranscript(db, store, admin, "00000000-0000-4000-8000-000000000000")).rejects.toBeInstanceOf(NotFoundError);
  });
});
