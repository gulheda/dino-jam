import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { passwordPolicy } from "@/server/services/auth.schema";

describe("parola", () => {
  it("Argon2id ile özetlenir ve doğrulanır", async () => {
    const h = await hashPassword("Dino2027test");
    expect(h.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(h, "Dino2027test")).toBe(true);
    expect(await verifyPassword(h, "yanlis2027x")).toBe(false);
  });
  it("politika: en az 10 karakter, harf ve rakam", () => {
    expect(passwordPolicy.safeParse("Dino2027test").success).toBe(true);
    expect(passwordPolicy.safeParse("kisa1").success).toBe(false);
    expect(passwordPolicy.safeParse("sadeceharfler").success).toBe(false);
    expect(passwordPolicy.safeParse("1234567890").success).toBe(false);
  });
});
