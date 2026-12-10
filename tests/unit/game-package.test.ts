import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { contentTypeOf, parseGamePackage, safeAssetPath, safeExternalUrl } from "@/lib/game-package";

const html = strToU8("<!doctype html><title>oyun</title>");

describe("oyun paketi (FR-12.1)", () => {
  it("tek HTML dosyası index.html olur", () => {
    const r = parseGamePackage("Oyunum.HTML", html);
    expect(r).toMatchObject({ ok: true, kind: "html", entryPath: "index.html" });
  });

  it("zip: tek üst klasör soyulur, __MACOSX atlanır, türler doğru", () => {
    const z = zipSync({ "build/index.html": html, "build/Build/game.wasm.gz": new Uint8Array([1, 2]), "__MACOSX/build/._index.html": new Uint8Array([0]), "build/.DS_Store": new Uint8Array([0]) });
    const r = parseGamePackage("oyun.zip", z);
    if (!r.ok) throw new Error(r.reason);
    expect(r.assets.map((a) => a.path).sort()).toEqual(["Build/game.wasm.gz", "index.html"]);
    expect(r.assets.find((a) => a.path.endsWith(".gz"))).toMatchObject({ contentType: "application/wasm", contentEncoding: "gzip" });
  });

  it("zip: kökte index.html yoksa, yol güvensizse veya dosya bozuksa reddedilir", () => {
    expect(parseGamePackage("a.zip", zipSync({ "game.html": html })).ok).toBe(false);
    expect(parseGamePackage("a.zip", zipSync({ "index.html": html, "../evil.js": html }))).toMatchObject({ ok: false });
    expect(parseGamePackage("a.zip", new Uint8Array([0x50, 0x4b, 1, 2, 3]))).toMatchObject({ ok: false, reason: "Zip dosyası okunamadı." });
    expect(parseGamePackage("a.exe", html)).toMatchObject({ ok: false });
    expect(parseGamePackage("a.html", new Uint8Array())).toMatchObject({ ok: false });
  });

  it("zip bombası: açılmış boyut sınırı aşılınca reddedilir", () => {
    const big = new Uint8Array(151 * 1024 * 1024); // sıfırlar: birkaç yüz KB'a sıkışır
    const r = parseGamePackage("bomba.zip", zipSync({ "index.html": html, "pad.bin": big }, { level: 9 }));
    expect(r).toMatchObject({ ok: false, reason: "Açılmış paket en fazla 150 MB olabilir." });
  });

  it("yardımcılar", () => {
    expect(safeAssetPath("a/b.js")).toBe(true);
    for (const bad of ["/etc/passwd", "a/../b", "a\\b", "", "a//b", "./a"]) expect(safeAssetPath(bad)).toBe(false);
    expect(contentTypeOf("x.data.br")).toEqual({ contentType: "application/octet-stream", contentEncoding: "br" });
    expect(safeExternalUrl("https://ornek.itch.io/oyun")).toBe("https://ornek.itch.io/oyun");
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("http://ornek.com")).toBeNull();
  });
});
