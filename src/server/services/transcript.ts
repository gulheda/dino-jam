import { eq } from "drizzle-orm";
import { extractText, getDocumentProxy } from "unpdf";
import { can, type Actor } from "../auth/can";
import type { Db } from "../db/client";
import { applications, files } from "../db/schema";
import { ForbiddenError, NotFoundError } from "../errors";
import type { BlobStore } from "../storage";

export type TranscriptCheck = {
  /** PDF'te okunabilir metin var mı (taranmış görüntü PDF'te yoktur). */
  hasText: boolean;
  /** Transkriptteki son AGNO, yüzde birlik (3,45 → 345); bulunamazsa null. */
  gpaCenti: number | null;
  isBaun: boolean;
  studentNoFound: boolean;
};

// BAÜN transkripti "GNO: (CGPA) 2.73" yazar (2026-12-28 gerçek belgeyle görüldü); parantezli İngilizce karşılık atlanır.
// shortcut: diğer etiketler tahmin; okunamazsa komisyon elle bakar.
const GPA_RE = /(?:A\s?G\s?N\s?O|G\s?A\s?N\s?O|\bG\s?N\s?O|A[ğg][ıi]rl[ıi]kl[ıi]\s+Genel\s+Not\s+Ortalamas[ıi]|Genel\s+(?:A[ğg][ıi]rl[ıi]kl[ıi]\s+)?Not\s+Ortalamas[ıi])\s*[:=]?\s*(?:\([^)]{0,40}\)\s*)?([0-4][.,]\d{1,2})\b/giu;

/** Transkript metninden AGNO, BAÜN ibaresi ve öğrenci numarası (saf fonksiyon). Birden çok AGNO varsa sonuncusu güncel olandır. */
export function parseTranscript(text: string, studentNo: string): TranscriptCheck {
  const flat = text.replace(/\s+/g, " ");
  const last = [...flat.matchAll(GPA_RE)].at(-1)?.[1];
  const no = studentNo.replace(/\s/g, "");
  return {
    hasText: flat.trim().length > 0,
    gpaCenti: last ? Math.round(Number(last.replace(",", ".")) * 100) : null,
    isBaun: /bal[ıi]kesir\s+[üu]niversitesi/u.test(flat.toLocaleLowerCase("tr")),
    studentNoFound: no.length > 0 && flat.replace(/\s/g, "").includes(no),
  };
}

/** Komisyon için transkripti otomatik ön inceleme. Karar yine organizatörün "öğrenciliği onayla" adımındadır. */
export async function checkTranscript(db: Db, store: BlobStore, actor: Actor, applicationId: string): Promise<TranscriptCheck | null> {
  const [row] = await db.select({ eventId: applications.eventId, ownerId: applications.userId, studentNo: applications.studentNo, key: files.storageKey })
    .from(applications).innerJoin(files, eq(files.id, applications.transcriptFileId)).where(eq(applications.id, applicationId));
  if (!row) return null;
  if (!can(actor, "application.read", { eventId: row.eventId, ownerId: row.ownerId })) throw new ForbiddenError();
  const bytes = await store.get(row.key);
  if (!bytes) throw new NotFoundError("Transkript bulunamadı.");
  try {
    // pdf.js tamponu kendine alır; kopya ver.
    const { text } = await extractText(await getDocumentProxy(new Uint8Array(bytes)), { mergePages: true });
    return parseTranscript(text, row.studentNo);
  } catch {
    return { hasText: false, gpaCenti: null, isBaun: false, studentNoFound: false };
  }
}
