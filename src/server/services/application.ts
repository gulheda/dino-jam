import { createHash } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { can, type Actor } from "../auth/can";
import { randomToken, tokenHash } from "../auth/tokens";
import type { Db } from "../db/client";
import { applications, auditLogs, emailOutbox, eventFormFields, eventStages, events, files } from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError, isUniqueViolation } from "../errors";
import { validatePdf } from "../files/pdf";
import { githubLogin } from "./github";
import { enqueueJob } from "./jobs";
import { getStore, type BlobStore } from "../storage";
import { applicationInput, buildExtraSchema, type ApplicationInput, type FormFieldDef } from "./application.schema";
import { eventColumns } from "./event-columns";

const INVALID = "Formda düzeltilmesi gereken alanlar var.";

async function loadFields(db: Db, eventId: string): Promise<FormFieldDef[]> {
  return db.select({
    key: eventFormFields.key, label: eventFormFields.label, type: eventFormFields.type, required: eventFormFields.required,
    options: eventFormFields.options, help: eventFormFields.help,
  }).from(eventFormFields).where(eq(eventFormFields.eventId, eventId)).orderBy(asc(eventFormFields.position));
}

const isOpen = (e: { applicationOpensAt: Date | null; applicationClosesAt: Date | null }, now: Date) =>
  !!e.applicationOpensAt && e.applicationOpensAt <= now && (!e.applicationClosesAt || now < e.applicationClosesAt);

/** SCR-05 için form tanımı: yayındaki etkinlik, dinamik alanlar ve pencere durumu. */
export async function getApplicationForm(db: Db, slug?: string, now = new Date()) {
  const [event] = await db.select({
    id: events.id, slug: events.slug, name: events.name, quota: events.quota,
    applicationOpensAt: events.applicationOpensAt, applicationClosesAt: events.applicationClosesAt,
  }).from(events).where(slug ? and(eq(events.slug, slug), eq(events.status, "published")) : eq(events.status, "published"))
    .orderBy(desc(events.year)).limit(1);
  if (!event) throw new NotFoundError("Başvuru alan bir etkinlik yok.");
  return { event, fields: await loadFields(db, event.id), open: isOpen(event, now) };
}

type SubmitOptions = { transcript?: { name: string; bytes: Uint8Array }; store?: BlobStore; now?: Date };

/**
 * Başvuru gönderir (FR-03). Doğrulama → PDF depoya → tek transaction'da dosya + başvuru + e-posta.
 * Mükerrer başvuru UNIQUE(event_id, student_no) ile reddedilir (AT-01); transaction düşerse dosya silinir.
 */
export async function submitApplication(db: Db, raw: ApplicationInput, { transcript, store = getStore(), now = new Date() }: SubmitOptions = {}) {
  const fields: Record<string, string[] | undefined> = {};
  const parsed = applicationInput.safeParse(raw);
  if (!parsed.success) Object.assign(fields, parsed.error.flatten().fieldErrors);

  const eventId = parsed.success ? parsed.data.eventId : typeof raw.eventId === "string" ? raw.eventId : "";
  const [event] = /^[0-9a-f-]{36}$/i.test(eventId) ? await db.select(eventColumns).from(events).where(eq(events.id, eventId)) : [];
  if (!event || event.status !== "published") throw new NotFoundError("Etkinlik bulunamadı.");
  if (!isOpen(event, now)) throw new ConflictError("Bu etkinliğin başvuru dönemi açık değil.");

  const extra = buildExtraSchema(await loadFields(db, event.id)).safeParse(raw.extra ?? {});
  if (!extra.success) {
    for (const issue of extra.error.issues) {
      const key = `extra_${String(issue.path[0])}`;
      fields[key] ??= [issue.message];
    }
  }
  if (!transcript) fields.transcript = ["Transkript yüklemen gerekiyor."];
  else {
    try { validatePdf(transcript.name, transcript.bytes); } catch (err) {
      if (err instanceof ValidationError) Object.assign(fields, err.fields); else throw err;
    }
  }
  if (Object.keys(fields).length > 0 || !parsed.success || !extra.success || !transcript) {
    throw new ValidationError(INVALID, fields as Record<string, string[]>);
  }

  const input = parsed.data;
  const cleanExtra = Object.fromEntries(Object.entries(extra.data).filter(([, v]) => v !== undefined)) as Record<string, string | boolean>;
  const storageKey = `transcripts/${randomToken()}`;
  await store.put(storageKey, transcript.bytes);
  const trackingToken = randomToken();
  try {
    const row = await db.transaction(async (tx) => {
      const [file] = await tx.insert(files).values({
        eventId: event.id, purpose: "transcript", storageKey, contentType: "application/pdf",
        sizeBytes: transcript.bytes.length, sha256: createHash("sha256").update(transcript.bytes).digest("hex"),
      }).returning({ id: files.id });
      const { kvkkConsent: _consent, extra: _extra, ...base } = input;
      const [app] = await tx.insert(applications).values({
        ...base, githubUrl: input.githubUrl ?? null, extra: cleanExtra, transcriptFileId: file!.id,
        kvkkConsentAt: now, trackingTokenHash: tokenHash(trackingToken),
      }).returning({ id: applications.id, status: applications.status });
      const login = githubLogin(input.githubUrl);
      if (login) await enqueueJob(tx, "github.fetch", { applicationId: app!.id, login }, now);
      await tx.insert(emailOutbox).values({
        toAddress: input.email, template: "application_received",
        payload: { name: input.fullName, event: event.name, link: `/lobi/basvuru?k=${trackingToken}` },
      });
      return app!;
    });
    return { ...row, trackingToken };
  } catch (err) {
    await store.delete(storageKey).catch(() => undefined);
    if (isUniqueViolation(err)) throw new ConflictError("Bu öğrenci numarasıyla bu etkinliğe zaten başvuru yapılmış.");
    throw err;
  }
}

/** SCR-06: takip bağlantısıyla durum. Kişisel veriden yalnızca ad döner. */
export async function getApplicationStatus(db: Db, token: string | undefined | null) {
  if (!token) return null;
  const [row] = await db.select({
    id: applications.id, fullName: applications.fullName, status: applications.status, createdAt: applications.createdAt,
    confirmDeadline: applications.confirmDeadline, waitlistRank: applications.waitlistRank, respondedAt: applications.respondedAt,
    eventId: events.id, eventName: events.name, eventSlug: events.slug,
  }).from(applications).innerJoin(events, eq(events.id, applications.eventId))
    .where(eq(applications.trackingTokenHash, tokenHash(token)));
  if (!row) return null;
  const [stage] = await db.select({ endsAt: eventStages.endsAt }).from(eventStages)
    .where(and(eq(eventStages.eventId, row.eventId), eq(eventStages.code, "1-2")));
  const { eventId: _e, ...rest } = row;
  return { ...rest, resultAt: stage?.endsAt ?? null };
}

/** Transkript indirme. Etkinliğin organizatörü/admin ya da başvurunun sahibi (AT-06). */
export async function getTranscript(db: Db, store: BlobStore, actor: Actor, fileId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(fileId)) throw new NotFoundError("Dosya bulunamadı.");
  const [row] = await db.select({ file: files, ownerId: applications.userId }).from(files)
    .innerJoin(applications, eq(applications.transcriptFileId, files.id)).where(eq(files.id, fileId));
  if (!row) throw new NotFoundError("Dosya bulunamadı.");
  if (!can(actor, "application.read", { eventId: row.file.eventId, ownerId: row.ownerId })) throw new ForbiddenError();
  const bytes = await store.get(row.file.storageKey);
  if (!bytes) throw new NotFoundError("Dosya bulunamadı.");
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId: row.file.eventId, action: "file.transcript_downloaded", entity: "file", entityId: row.file.id });
  return { bytes, size: row.file.sizeBytes };
}

/** Etkinliğin başvuruları (organizatör/admin). Başka etkinliğin organizatörü 403 alır (AT-07). */
export async function listApplications(db: Db, actor: Actor, eventId: string) {
  if (!can(actor, "application.read", { eventId })) throw new ForbiddenError();
  return db.select({
    id: applications.id, fullName: applications.fullName, faculty: applications.faculty, department: applications.department,
    classYear: applications.classYear, status: applications.status, createdAt: applications.createdAt,
  }).from(applications).where(eq(applications.eventId, eventId)).orderBy(desc(applications.createdAt));
}
