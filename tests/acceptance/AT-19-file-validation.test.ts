import { eq } from "drizzle-orm";
import { deflateSync } from "node:zlib";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/server/db/client";
import { applications, events, files } from "@/server/db/schema";
import { ValidationError } from "@/server/errors";
import { MAX_PDF_BYTES, validatePdf } from "@/server/files/pdf";
import { submitApplication } from "@/server/services/application";
import { memoryStore } from "@/server/storage";
import { applicationForm, freshDb, pdfBytes } from "../helpers";

const bytes = (s: string) => new TextEncoder().encode(s);

describe("AT-19 Zararlı veya izinsiz türde dosya reddedilir", () => {
  it("geçerli PDF kabul edilir", () => {
    expect(() => validatePdf("transkript.pdf", pdfBytes())).not.toThrow();
  });

  it.each([
    ["uzantısı .pdf olan çalıştırılabilir dosya", "virus.pdf", bytes("MZ\x90\x00 This program cannot be run in DOS mode")],
    ["PDF imzalı ama .exe uzantılı", "transkript.exe", pdfBytes()],
    ["HTML", "transkript.pdf", bytes("<html><script>alert(1)</script></html>")],
    ["boş dosya", "transkript.pdf", new Uint8Array()],
    ["%%EOF olmayan kesik PDF", "transkript.pdf", bytes("%PDF-1.7\n1 0 obj << >> endobj\n")],
    ["JavaScript içeren PDF", "transkript.pdf", pdfBytes("1 0 obj << /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >> endobj")],
    ["kaçışla gizlenmiş JavaScript", "transkript.pdf", pdfBytes("1 0 obj << /S /J#61vaScript >> endobj")],
    ["dosya çalıştıran /Launch", "transkript.pdf", pdfBytes("1 0 obj << /S /Launch /F (cmd.exe) >> endobj")],
    ["gömülü dosya", "transkript.pdf", pdfBytes("1 0 obj << /Type /EmbeddedFile >> endobj")],
  ])("%s reddedilir", (_label, name, data) => {
    expect(() => validatePdf(name, data)).toThrow(ValidationError);
  });

  const withStream = (content: Buffer) => {
    const head = Buffer.from("%PDF-1.7\n1 0 obj << /Type /ObjStm /Filter /FlateDecode >>\nstream\n", "latin1");
    const tail = Buffer.from("\nendstream\nendobj\ntrailer << >>\n%%EOF\n", "latin1");
    return new Uint8Array(Buffer.concat([head, content, tail]));
  };

  it("sıkıştırılmış akışa gizlenmiş JavaScript reddedilir, zararsız akış kabul edilir", () => {
    expect(() => validatePdf("t.pdf", withStream(deflateSync("<< /S /JavaScript /JS (x) >>")))).toThrow(/etkin içerik/);
    expect(() => validatePdf("t.pdf", withStream(deflateSync("BT /F1 12 Tf (Not ortalamasi 3.2) Tj ET")))).not.toThrow();
  });

  it("sıkıştırma bombası reddedilir", () => {
    expect(() => validatePdf("t.pdf", withStream(deflateSync(Buffer.alloc(60 * 1024 * 1024))))).toThrow(/çok büyük/);
  });

  it("10 MB üstü reddedilir", () => {
    const big = new Uint8Array(MAX_PDF_BYTES + 1);
    big.set(pdfBytes());
    expect(() => validatePdf("transkript.pdf", big)).toThrow(/10 MB/);
  });

  describe("başvuru akışında", () => {
    let db: Db;
    let eventId: string;
    beforeAll(async () => {
      db = await freshDb();
      eventId = (await db.select().from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    });

    it("zararlı dosyalı başvuru kaydedilmez, depoya ve files tablosuna hiçbir şey yazılmaz", async () => {
      const store = memoryStore();
      const err = await submitApplication(db, applicationForm(eventId), {
        store, transcript: { name: "transkript.pdf", bytes: pdfBytes("<< /S /JavaScript >>") },
      }).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ValidationError);
      expect((err as ValidationError).fields.transcript?.[0]).toMatch(/PDF/);
      expect(store.size()).toBe(0);
      expect(await db.select().from(files)).toHaveLength(0);
      expect(await db.select().from(applications)).toHaveLength(0);
    });

    it("transkriptsiz başvuru reddedilir", async () => {
      await expect(submitApplication(db, applicationForm(eventId), { store: memoryStore() })).rejects.toBeInstanceOf(ValidationError);
    });
  });
});
