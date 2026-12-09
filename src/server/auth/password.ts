import { hash, verify } from "@node-rs/argon2";

// OWASP önerisi: Argon2id, m=19 MiB, t=2, p=1 (@node-rs/argon2 varsayılan algoritması Argon2id).
const OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(password: string) {
  return hash(password, OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string) {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

/** Kullanıcı yoksa da aynı sürede yanıt vermek için sahte doğrulama (zamanlama sızıntısını azaltır). */
let dummy: Promise<string> | null = null;
export async function dummyVerify(password: string) {
  dummy ??= hashPassword("dummy-password-0");
  await verifyPassword(await dummy, password);
}
