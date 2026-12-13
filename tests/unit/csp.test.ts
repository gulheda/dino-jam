import { describe, expect, it } from "vitest";
import { buildCsp } from "@/lib/csp";

describe("içerik güvenliği politikası (NFR-SEC.5)", () => {
  it("betikler yalnızca nonce ile; eval yalnızca geliştirmede; çerçevelenme yok", () => {
    const p = buildCsp({ nonce: "abc", dev: false });
    expect(p).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(p).not.toContain("unsafe-eval");
    expect(p).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(p).toContain("frame-ancestors 'none'");
    expect(p).toContain("object-src 'none'");
    expect(p).toContain("form-action 'self'");
    expect(p).not.toContain("upgrade-insecure-requests");
    expect(buildCsp({ nonce: "x", dev: true })).toContain("'unsafe-eval'");
  });

  it("oyun origin'i yalnızca frame-src'ye eklenir; HTTPS'te istekler yükseltilir", () => {
    const p = buildCsp({ nonce: "n", dev: false, playOrigin: "https://play.dinojam.example/", https: true });
    expect(p).toContain("frame-src 'self' https://play.dinojam.example;");
    expect(p).not.toMatch(/script-src[^;]*play\./);
    expect(p.endsWith("upgrade-insecure-requests")).toBe(true);
  });
});
