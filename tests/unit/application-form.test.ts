import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/server/db/client";
import { applications, emailOutbox, events } from "@/server/db/schema";
import { ConflictError, ValidationError } from "@/server/errors";
import { getApplicationForm, getApplicationStatus, submitApplication } from "@/server/services/application";
import { memoryStore } from "@/server/storage";
import { applicationForm, freshDb, pdfBytes } from "../helpers";

describe("başvuru formu: dinamik alanlar, KVKK, Lobi takibi", () => {
  let db: Db;
  let eventId: string;
  const store = memoryStore();
  let n = 0;
  const submit = (overrides: Record<string, unknown> = {}, now?: Date) => submitApplication(db, applicationForm(eventId, { studentNo: `20200${++n}000`, ...overrides }), {
    store, transcript: { name: "t.pdf", bytes: pdfBytes() }, now,
  });
  const fieldsOf = (p: Promise<unknown>) => p.then(() => ({}), (e: unknown) => (e as ValidationError).fields);

  beforeAll(async () => {
    db = await freshDb();
    eventId = (await db.select().from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
  });

  it("form, etkinliğin dinamik alanlarını sırasıyla döner", async () => {
    const form = await getApplicationForm(db, "dino-jam-2027");
    expect(form.open).toBe(true);
    expect(form.fields.map((f) => f.key)).toEqual(["laptop", "engine", "portfolio"]);
  });

  it("zorunlu dinamik alan boşsa ve seçenek dışı değer gelirse alan hatası", async () => {
    expect(await fieldsOf(submit({ extra: {} }))).toHaveProperty("extra_laptop");
    expect(await fieldsOf(submit({ extra: { laptop: "Belki" } }))).toHaveProperty("extra_laptop");
    expect(await fieldsOf(submit({ extra: { laptop: "Evet", portfolio: "javascript:alert(1)" } }))).toHaveProperty("extra_portfolio");
  });

  it("tanımsız dinamik anahtarlar kaydedilmez", async () => {
    const res = await submit({ extra: { laptop: "Evet", engine: "Godot", hack: "x" } });
    const [row] = await db.select().from(applications).where(eq(applications.id, res.id));
    expect(row!.extra).toEqual({ laptop: "Evet", engine: "Godot" });
  });

  it("KVKK rızası olmadan başvuru alınmaz", async () => {
    expect(await fieldsOf(submit({ kvkkConsent: false }))).toHaveProperty("kvkkConsent");
  });

  it("başvuru dönemi dışında 409", async () => {
    await expect(submit({}, new Date(Date.now() + 400 * 86400000))).rejects.toBeInstanceOf(ConflictError);
  });

  it("Lobi bağlantısı e-postaya yazılır, durum yalnızca doğru belirteçle görünür", async () => {
    const res = await submit({ email: "lobi@ogr.balikesir.edu.tr" });
    const [mail] = await db.select().from(emailOutbox).where(eq(emailOutbox.toAddress, "lobi@ogr.balikesir.edu.tr"));
    expect(mail!.template).toBe("application_received");
    expect(mail!.payload.link).toBe(`/lobi/basvuru?k=${res.trackingToken}`);
    const [row] = await db.select().from(applications).where(eq(applications.id, res.id));
    expect(row!.trackingTokenHash).not.toBe(res.trackingToken);

    const status = await getApplicationStatus(db, res.trackingToken);
    expect(status?.status).toBe("submitted");
    expect(status?.eventName).toBe("DINO JAM 2027");
    expect(status).not.toHaveProperty("phone");
    expect(status).not.toHaveProperty("studentNo");
    expect(await getApplicationStatus(db, "yanlis-belirtec")).toBeNull();
  });
});
