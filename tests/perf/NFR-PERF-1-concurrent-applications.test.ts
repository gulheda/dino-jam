import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { applications, emailOutbox, events, files } from "@/server/db/schema";
import { submitApplication } from "@/server/services/application";
import { memoryStore } from "@/server/storage";
import { applicationForm, freshDb, pdfBytes } from "../helpers";

/**
 * NFR-PERF.1: 100 eş zamanlı başvuru gönderiminde hata oranı %1'in altında.
 * Servis katmanında ölçülür (doğrulama + PDF tarama + dosya yazma + transaction + e-posta kuyruğu).
 * Sentetik veri: her gönderim farklı öğrenci numarası ve e-posta.
 */
describe("NFR-PERF.1 100 eş zamanlı başvuru", () => {
  it("hata oranı %1'in altında; her başarılı gönderim tek satır, tek dosya, tek e-posta", async () => {
    const db = await freshDb();
    const [ev] = await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027"));
    const store = memoryStore();
    const N = 100;
    const t0 = performance.now();
    const results = await Promise.allSettled(Array.from({ length: N }, (_, i) => submitApplication(db, applicationForm(ev!.id, {
      studentNo: `2027${String(i).padStart(5, "0")}`, email: `yuk${i}@ogr.balikesir.edu.tr`, fullName: `Yük Testi ${i}`,
    }), { store, transcript: { name: "transkript.pdf", bytes: pdfBytes() } })));
    const ms = performance.now() - t0;
    const failed = results.filter((r) => r.status === "rejected");
    const errorRate = failed.length / N;
    console.info(`NFR-PERF.1: ${N} gönderim, ${failed.length} hata (%${(errorRate * 100).toFixed(1)}), toplam ${ms.toFixed(0)} ms, ortalama ${(ms / N).toFixed(1)} ms`);
    if (failed.length) console.info((failed[0] as PromiseRejectedResult).reason);
    expect(errorRate).toBeLessThan(0.01);
    expect(await db.select().from(applications).where(eq(applications.eventId, ev!.id))).toHaveLength(N);
    expect(await db.select().from(files)).toHaveLength(N);
    expect(store.size()).toBe(N);
    expect((await db.select().from(emailOutbox).where(eq(emailOutbox.template, "application_received"))).length).toBe(N);
  }, 120_000);
});
