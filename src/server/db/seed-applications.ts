import { createHash } from "node:crypto";
import { count, eq } from "drizzle-orm";
import { randomToken, tokenHash } from "../auth/tokens";
import type { BlobStore } from "../storage";
import type { Db } from "./client";
import { applicationReviews, applications, events, files, users } from "./schema";

/** Sentetik transkript: gerçek öğrenci verisi değil, yalnızca PDF imzasını geçen küçük bir belge. */
const pdf = (name: string, gpa: string) =>
  new TextEncoder().encode(`%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n% SENTETIK TRANSKRIPT - ${name} - AGNO ${gpa}\ntrailer << /Root 1 0 R >>\n%%EOF\n`);

type Demo = [name: string, category: "programmer" | "designer", classYear: number, gpa: number, verified: "both" | "email" | "none", scores: [number, number, number] | null];

/** Ad soyadlar uydurmadır; öğrenci numaraları 9999 ile başlar, gerçek bir öğrenciyle çakışmaz. */
const DEMO: Demo[] = [
  ["Ece Yıldırım", "programmer", 2, 352, "both", [9, 8, 9]],
  ["Mert Aksoy", "programmer", 3, 298, "both", [8, 9, 7]],
  ["Zeynep Kaya", "designer", 2, 341, "both", [10, 8, 8]],
  ["Can Demir", "programmer", 4, 265, "both", [7, 7, 6]],
  ["Elif Şahin", "designer", 3, 318, "both", [8, 7, 8]],
  ["Burak Çelik", "programmer", 1, 377, "email", [9, 6, 9]],
  ["Selin Arslan", "designer", 2, 284, "email", null],
  ["Kerem Öztürk", "programmer", 3, 231, "none", null],
];

/** Aday değerlendirme demosu (ödev 03–04): dino-jam-2027'ye sentetik başvurular. Başvuru varsa bir şey eklemez; üretimde çağrılmaz. */
export async function seedApplicationsDemo(db: Db, store: BlobStore) {
  const [ev] = await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027"));
  if (!ev) return false;
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(applications).where(eq(applications.eventId, ev.id));
  if (n > 0) return false;
  const [org] = await db.select({ id: users.id }).from(users).where(eq(users.email, "organizator@demo.dinojam.test"));
  const now = Date.now();
  let i = 0;
  for (const [name, category, classYear, gpa, verified, scores] of DEMO) {
    i++;
    const bytes = pdf(name, (gpa / 100).toFixed(2));
    const storageKey = `transcripts/${randomToken()}`;
    await store.put(storageKey, bytes);
    const [file] = await db.insert(files).values({
      eventId: ev.id, purpose: "transcript", storageKey, contentType: "application/pdf", sizeBytes: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    }).returning({ id: files.id });
    const slug = name.toLocaleLowerCase("tr").replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u").replace(/\s+/g, ".");
    const at = new Date(now - (10 - i) * 86400_000);
    const [app] = await db.insert(applications).values({
      eventId: ev.id, studentNo: `99990${String(i).padStart(4, "0")}`, fullName: name, email: `${slug}@ogr.balikesir.edu.tr`,
      phone: `+90 555 000 00${String(i).padStart(2, "0")}`, faculty: category === "designer" ? "Güzel Sanatlar Fakültesi" : "Mühendislik Fakültesi",
      department: category === "designer" ? "Grafik Tasarımı" : "Bilgisayar Mühendisliği", classYear, category, gpaCenti: gpa,
      technologies: category === "designer" ? "Aseprite, Figma, Blender" : "Unity, C#, Godot",
      experience: i % 2 ? "Bir okul jam'ine katıldım, küçük bir platform oyunu yaptım." : null,
      motivation: "Takım içinde baştan sona bir oyun çıkarmayı öğrenmek istiyorum.", extra: { laptop: "Evet" },
      transcriptFileId: file!.id, kvkkConsentAt: at, trackingTokenHash: tokenHash(randomToken()), createdAt: at,
      status: scores ? "under_review" : "submitted",
      emailVerifiedAt: verified === "none" ? null : at,
      studentVerifiedAt: verified === "both" ? at : null, studentVerifiedBy: verified === "both" ? org?.id ?? null : null,
    }).returning({ id: applications.id });
    if (scores && org) {
      await db.insert(applicationReviews).values({ applicationId: app!.id, reviewerId: org.id,
        scores: { "Motivasyon": scores[0], "Deneyim ve portfolyo": scores[1], "Akademik durum": scores[2] } });
    }
  }
  return true;
}
