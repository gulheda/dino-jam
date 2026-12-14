import { createPgliteDb, type Db } from "@/server/db/client";
import { applications, eventRoleAssignments, users } from "@/server/db/schema";
import { seedIfEmpty } from "@/server/db/seed";
import { hashPassword } from "@/server/auth/password";
import type { Role } from "@/server/auth/can";

/** Her test dosyası kendi bellek içi Postgres'ini (PGlite) açar; sentetik veriyle doldurur. */
export async function freshDb({ seed = true } = {}) {
  const db = await createPgliteDb();
  if (seed) await seedIfEmpty(db);
  return db;
}

export const TEST_PASSWORD = "Dino2027test";

/** Test kullanıcısı + (isteğe bağlı) etkinlik rolleri. */
export async function makeUser(db: Db, email: string, roles: { role: Role; eventId: string | null }[] = [], opts: { active?: boolean; mustChange?: boolean } = {}) {
  const [u] = await db.insert(users).values({
    email, fullName: email.split("@")[0]!, passwordHash: await hashPassword(TEST_PASSWORD),
    isActive: opts.active ?? true, mustChangePassword: opts.mustChange ?? false,
  }).returning();
  if (roles.length) await db.insert(eventRoleAssignments).values(roles.map((r) => ({ userId: u!.id, ...r })));
  return u!;
}

/** En küçük geçerli PDF (sentetik). `body` ile içerik eklenebilir. */
export function pdfBytes(body = "1 0 obj << /Type /Catalog >> endobj") {
  return new TextEncoder().encode(`%PDF-1.7\n${body}\ntrailer << /Root 1 0 R >>\n%%EOF\n`);
}

/** Başvuru formu için geçerli girdi. */
export function applicationForm(eventId: string, overrides: Record<string, unknown> = {}) {
  return {
    eventId, studentNo: "202012345", fullName: "Deneme Öğrenci", email: "deneme@ogr.balikesir.edu.tr",
    phone: "+90 555 000 0000", faculty: "Mühendislik Fakültesi", department: "Bilgisayar Mühendisliği",
    classYear: 2, gpa: "3,20", category: "programmer" as const, motivation: "Oyun geliştirmeyi takım içinde öğrenmek istiyorum.", kvkkConsent: true,
    extra: { laptop: "Evet" }, ...overrides,
  };
}

let appSeq = 0;
/** Servisi atlayarak doğrudan başvuru satırı ekler (sıralama/değerlendirme testleri için). */
export async function insertApplication(db: Db, eventId: string, o: Partial<typeof applications.$inferInsert> = {}) {
  appSeq += 1;
  const [row] = await db.insert(applications).values({
    eventId, studentNo: `2020${String(appSeq).padStart(5, "0")}`, fullName: `Aday ${appSeq}`, email: `aday${appSeq}@ogr.balikesir.edu.tr`,
    phone: "05550000000", faculty: "Mühendislik Fakültesi", department: "Bilgisayar Mühendisliği", classYear: 4,
    motivation: "Takımla oyun geliştirmek istiyorum.", gpaCenti: 300,
    // Kabul doğrulama ister (ödev 03); sıralama testleri doğrulanmış aday varsayar.
    emailVerifiedAt: new Date(0), studentVerifiedAt: new Date(0), ...o,
  }).returning();
  return row!;
}
