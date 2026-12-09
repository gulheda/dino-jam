import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/server/db/client";
import { applications, events } from "@/server/db/schema";
import { ConflictError } from "@/server/errors";
import { submitApplication } from "@/server/services/application";
import { memoryStore } from "@/server/storage";
import { applicationForm, freshDb, pdfBytes } from "../helpers";

describe("AT-01 Aynı öğrencinin aynı etkinliğe ikinci başvurusu reddedilir", () => {
  let db: Db;
  let eventId: string;
  const store = memoryStore();
  const submit = (overrides = {}) => submitApplication(db, applicationForm(eventId, overrides), {
    store, transcript: { name: "transkript.pdf", bytes: pdfBytes() },
  });

  beforeAll(async () => {
    db = await freshDb();
    const [ev] = await db.select().from(events).where(eq(events.slug, "dino-jam-2027"));
    eventId = ev!.id;
  });

  it("ilk başvuru kabul edilir", async () => {
    const res = await submit();
    expect(res.status).toBe("submitted");
  });

  it("aynı öğrenci no ile ikinci başvuru 409 döner, tabloda tek satır kalır", async () => {
    await expect(submit({ email: "baska@ogr.balikesir.edu.tr", fullName: "Başka İsim" })).rejects.toBeInstanceOf(ConflictError);
    const rows = await db.select().from(applications).where(eq(applications.studentNo, "202012345"));
    expect(rows).toHaveLength(1);
  });

  it("eş zamanlı iki gönderimden yalnızca biri kaydedilir ve reddedilenin dosyası silinir", async () => {
    const before = store.size();
    const results = await Promise.allSettled([submit({ studentNo: "202099999" }), submit({ studentNo: "202099999" })]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect(store.size()).toBe(before + 1);
  });

  it("BAÜN dışı e-posta reddedilir", async () => {
    await expect(submit({ studentNo: "202011111", email: "x@gmail.com" })).rejects.toThrow(/düzeltilmesi/);
  });
});
