import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/server/db/client";
import { dbStore } from "@/server/storage";
import { freshDb } from "../helpers";

/** FILE_STORE=db: kalıcı diski olmayan barındırmada dosyalar Postgres'te (Render ücretsiz plan). */
describe("veritabanı dosya deposu", () => {
  let db: Db;
  beforeAll(async () => { db = await freshDb({ seed: false }); });

  it("yazar, okur, siler; ikinci yazımı ve güvensiz anahtarı reddeder", async () => {
    const store = dbStore(async () => db);
    const key = "media/dbstore-test-key-0000000001";
    const bytes = new Uint8Array([0, 1, 2, 250, 255]);
    await store.put(key, bytes);
    expect(Array.from((await store.get(key))!)).toEqual([0, 1, 2, 250, 255]);
    await expect(store.put(key, bytes)).rejects.toThrow();
    await expect(store.put("../etc/passwd", bytes)).rejects.toThrow(/anahtar/);
    await store.delete(key);
    expect(await store.get(key)).toBeNull();
    await store.delete(key); // olmayanı silmek hata vermez
  });
});
