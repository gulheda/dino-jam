import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { dumpPglite, restorePglite } from "@/server/ops/backup";

describe("yedek ve geri yükleme (NFR-OPS.2)", () => {
  const root = mkdtempSync(path.join(tmpdir(), "dino-yedek-"));
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("PGlite dökümü boş klasöre aynen geri yüklenir; dolu klasörün üzerine yazılmaz", async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const src = path.join(root, "kaynak");
    const a = new PGlite(src);
    await a.exec("create table t (id int primary key, ad text); insert into t values (1, 'Sentetik'), (2, 'Dino');");
    await a.close();

    const archive = await dumpPglite(src);
    expect(archive.byteLength).toBeGreaterThan(1000);
    expect([archive[0], archive[1]]).toEqual([0x1f, 0x8b]); // gzip

    const dst = path.join(root, "hedef");
    await restorePglite(archive, dst);
    const b = new PGlite(dst);
    expect((await b.query<{ ad: string }>("select ad from t order by id")).rows.map((r) => r.ad)).toEqual(["Sentetik", "Dino"]);
    await b.close();

    writeFileSync(path.join(root, "dolu.txt"), "x");
    await expect(restorePglite(archive, root)).rejects.toThrow(/boş değil/);
    await expect(dumpPglite(path.join(root, "yok"))).rejects.toThrow(/Veri klasörü yok/);
  }, 60_000);
});
