import { createHash } from "node:crypto";
import { and, count, eq, like } from "drizzle-orm";
import { randomToken, tokenHash } from "../auth/tokens";
import type { BlobStore } from "../storage";
import type { Db } from "./client";
import { applicationReviews, applications, events, files, users } from "./schema";

/** Metin içeren en küçük geçerli PDF (Helvetica, yalnızca ASCII). Demo transkriptleri ve testler için. */
export function textPdf(lines: string[]): Uint8Array {
  const body = lines.map((l, i) => `BT /F1 10 Tf 40 ${780 - i * 14} Td (${l.replace(/[()\\]/g, "")}) Tj ET`).join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${body.length} >>\nstream\n${body}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offs = objs.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(out);
}

const ascii = (s: string) => s.replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u")
  .replace(/Ç/g, "C").replace(/Ğ/g, "G").replace(/İ/g, "I").replace(/Ö/g, "O").replace(/Ş/g, "S").replace(/Ü/g, "U");

/** Sentetik BAÜN transkripti: uydurma ad, 9999'lu numara; gerçek öğrenci verisi değil. */
const transcript = (name: string, studentNo: string, gpaCenti: number) => textPdf([
  "T.C. Balikesir Universitesi", "Not Durum Belgesi (SENTETIK DEMO)", `Ad Soyad: ${ascii(name)}`, `Ogrenci No: ${studentNo}`,
  `AGNO: ${(gpaCenti / 100).toFixed(2).replace(".", ",")}`,
]);
/** Demoda otomatik kontrolün uyarısı görülsün diye bir adayın transkripti beyanından düşük. */
const transcriptGpa = (name: string, gpa: number) => (name === "Kerem Öztürk" ? gpa - 20 : gpa);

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
  if (n > 0) return refreshOldTranscripts(db, store, ev.id);
  const [org] = await db.select({ id: users.id }).from(users).where(eq(users.email, "organizator@demo.dinojam.test"));
  const now = Date.now();
  let i = 0;
  for (const [name, category, classYear, gpa, verified, scores] of DEMO) {
    i++;
    const bytes = transcript(name, `99990${String(i).padStart(4, "0")}`, transcriptGpa(name, gpa));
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

/** Eski demo transkriptleri metinsizdi; otomatik kontrol okuyabilsin diye bir kez yenilenir (tekrar çalışınca bir şey yapmaz). */
async function refreshOldTranscripts(db: Db, store: BlobStore, eventId: string) {
  const rows = await db.select({ fileId: files.id, key: files.storageKey, name: applications.fullName, no: applications.studentNo, gpa: applications.gpaCenti })
    .from(applications).innerJoin(files, eq(files.id, applications.transcriptFileId))
    .where(and(eq(applications.eventId, eventId), like(applications.studentNo, "99990%")));
  let changed = false;
  for (const r of rows) {
    const old = await store.get(r.key);
    if (!old || !new TextDecoder().decode(old).includes("SENTETIK TRANSKRIPT")) continue;
    const bytes = transcript(r.name, r.no, transcriptGpa(r.name, r.gpa ?? 300));
    // Depo aynı anahtara ikinci yazımı reddeder: yeni anahtara yaz, kaydı çevir, eskisini sil.
    const storageKey = `transcripts/${randomToken()}`;
    await store.put(storageKey, bytes);
    await db.update(files).set({ storageKey, sizeBytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") }).where(eq(files.id, r.fileId));
    await store.delete(r.key);
    changed = true;
  }
  return changed;
}
