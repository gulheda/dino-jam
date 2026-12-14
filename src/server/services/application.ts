import { createHash } from "node:crypto";
import { z } from "zod";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { can, type Actor } from "../auth/can";
import { randomToken, tokenHash } from "../auth/tokens";
import type { Db } from "../db/client";
import { applications, auditLogs, emailOutbox, eventFormFields, eventStages, events, files } from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError, isUniqueViolation } from "../errors";
import { validatePdf } from "../files/pdf";
import { githubLogin } from "./github";
import { enqueueJob } from "./jobs";
import { getStore, type BlobStore } from "../storage";
import { applicationInput, applicationUpdateInput, buildExtraSchema, parseFaculties, type ApplicationInput, type ApplicationUpdateInput, type FormFieldDef } from "./application.schema";
import { getEventSettings } from "./event-settings";
import { parse } from "./validation";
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
  const faculties = parseFaculties((await getEventSettings(db, event.id)).faculties.text);
  return { event, fields: await loadFields(db, event.id), faculties, open: isOpen(event, now) };
}

/** Fakülte/bölüm ayardaki listede mi (ödev 03). Liste boşsa serbest; fakültenin bölümü yoksa bölüm serbest. */
async function checkSchool(db: Db, eventId: string, faculty: string | undefined, department: string | undefined, fields: Record<string, string[] | undefined>) {
  const list = parseFaculties((await getEventSettings(db, eventId)).faculties.text);
  if (!list.length || !faculty) return;
  const f = list.find((x) => x.name.toLocaleLowerCase("tr") === faculty.toLocaleLowerCase("tr"));
  if (!f) { fields.faculty ??= ["Listeden fakülteni seç."]; return; }
  if (department && f.departments.length && !f.departments.some((d) => d.toLocaleLowerCase("tr") === department.toLocaleLowerCase("tr"))) {
    fields.department ??= ["Listeden bölümünü seç."];
  }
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
  await checkSchool(db, event.id, parsed.data?.faculty, parsed.data?.department, fields);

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
      const { kvkkConsent: _consent, extra: _extra, gpa, ...base } = input;
      const [app] = await tx.insert(applications).values({
        ...base, gpaCenti: gpa, githubUrl: input.githubUrl ?? null, portfolioUrl: input.portfolioUrl ?? null,
        experience: input.experience ?? null, technologies: input.technologies ?? null, motivation: input.motivation ?? null,
        extra: cleanExtra, transcriptFileId: file!.id,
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

const EDITABLE = ["submitted", "under_review"] as const;

/**
 * SCR-06: takip bağlantısıyla durum. Kişisel veriden yalnızca ad döner.
 * Bağlantı yalnızca başvuru e-postasına gider; ilk açılış e-posta adresinin sahibini doğrular (ödev 03).
 */
export async function getApplicationStatus(db: Db, token: string | undefined | null, now = new Date()) {
  if (!token) return null;
  const [row] = await db.select({
    id: applications.id, fullName: applications.fullName, status: applications.status, createdAt: applications.createdAt,
    confirmDeadline: applications.confirmDeadline, waitlistRank: applications.waitlistRank, respondedAt: applications.respondedAt,
    emailVerifiedAt: applications.emailVerifiedAt, studentVerifiedAt: applications.studentVerifiedAt, updatedAt: applications.updatedAt,
    eventId: events.id, eventName: events.name, eventSlug: events.slug,
    applicationOpensAt: events.applicationOpensAt, applicationClosesAt: events.applicationClosesAt,
  }).from(applications).innerJoin(events, eq(events.id, applications.eventId))
    .where(eq(applications.trackingTokenHash, tokenHash(token)));
  if (!row) return null;
  if (!row.emailVerifiedAt) {
    await db.update(applications).set({ emailVerifiedAt: now }).where(and(eq(applications.id, row.id), isNull(applications.emailVerifiedAt)));
    row.emailVerifiedAt = now;
  }
  const [stage] = await db.select({ endsAt: eventStages.endsAt }).from(eventStages)
    .where(and(eq(eventStages.eventId, row.eventId), eq(eventStages.code, "1-2")));
  const { eventId: _e, applicationOpensAt, applicationClosesAt, ...rest } = row;
  const canEdit = isOpen({ applicationOpensAt, applicationClosesAt }, now) && (EDITABLE as readonly string[]).includes(row.status);
  return { ...rest, resultAt: stage?.endsAt ?? null, canEdit, applicationClosesAt };
}

/** Düzenleme formu için başvurunun kendi değerleri (yalnızca takip bağlantısının sahibine). */
export async function getApplicationForEdit(db: Db, token: string | undefined | null, now = new Date()) {
  if (!token) return null;
  const [app] = await db.select().from(applications).where(eq(applications.trackingTokenHash, tokenHash(token)));
  if (!app) return null;
  const [event] = await db.select(eventColumns).from(events).where(eq(events.id, app.eventId));
  const faculties = parseFaculties((await getEventSettings(db, app.eventId)).faculties.text);
  return {
    app: {
      id: app.id, fullName: app.fullName, studentNo: app.studentNo, email: app.email, phone: app.phone, faculty: app.faculty,
      department: app.department, classYear: app.classYear, category: app.category, gpaCenti: app.gpaCenti, githubUrl: app.githubUrl,
      portfolioUrl: app.portfolioUrl, experience: app.experience, technologies: app.technologies, motivation: app.motivation,
      extra: app.extra, status: app.status,
    },
    eventName: event!.name, fields: await loadFields(db, app.eventId), faculties,
    canEdit: isOpen(event!, now) && (EDITABLE as readonly string[]).includes(app.status),
  };
}

/**
 * Başvuru sahibinin süre içinde güncellemesi (ödev 03). Belirteç yetkidir. Öğrenci no, e-posta ve etkinlik değişmez.
 * Transkript ya da not ortalaması değişirse öğrencilik onayı düşer; organizatör yeniden inceler.
 */
export async function updateApplication(db: Db, token: string | undefined | null, raw: ApplicationUpdateInput,
  { transcript, store = getStore(), now = new Date() }: SubmitOptions = {}) {
  const [app] = token ? await db.select().from(applications).where(eq(applications.trackingTokenHash, tokenHash(token))) : [];
  if (!app) throw new NotFoundError("Başvuru bulunamadı.");
  const [event] = await db.select(eventColumns).from(events).where(eq(events.id, app.eventId));
  if (!event || !isOpen(event, now)) throw new ConflictError("Başvuru dönemi kapandı; artık güncelleme yapılamaz.");
  if (!(EDITABLE as readonly string[]).includes(app.status)) throw new ConflictError("Karar verilmiş başvuru güncellenemez.");

  const fields: Record<string, string[] | undefined> = {};
  const parsed = applicationUpdateInput.safeParse(raw);
  if (!parsed.success) Object.assign(fields, parsed.error.flatten().fieldErrors);
  await checkSchool(db, event.id, parsed.data?.faculty, parsed.data?.department, fields);
  const extra = buildExtraSchema(await loadFields(db, event.id)).safeParse(raw.extra ?? {});
  if (!extra.success) for (const issue of extra.error.issues) fields[`extra_${String(issue.path[0])}`] ??= [issue.message];
  if (transcript) {
    try { validatePdf(transcript.name, transcript.bytes); } catch (err) {
      if (err instanceof ValidationError) Object.assign(fields, err.fields); else throw err;
    }
  }
  if (Object.keys(fields).length > 0 || !parsed.success || !extra.success) throw new ValidationError(INVALID, fields as Record<string, string[]>);

  const input = parsed.data;
  const cleanExtra = Object.fromEntries(Object.entries(extra.data).filter(([, v]) => v !== undefined)) as Record<string, string | boolean>;
  const storageKey = transcript ? `transcripts/${randomToken()}` : null;
  if (storageKey) await store.put(storageKey, transcript!.bytes);
  const reverify = !!transcript || input.gpa !== app.gpaCenti;
  try {
    await db.transaction(async (tx) => {
      let transcriptFileId = app.transcriptFileId;
      if (storageKey) {
        const [file] = await tx.insert(files).values({
          eventId: event.id, purpose: "transcript", storageKey, contentType: "application/pdf",
          sizeBytes: transcript!.bytes.length, sha256: createHash("sha256").update(transcript!.bytes).digest("hex"),
        }).returning({ id: files.id });
        transcriptFileId = file!.id;
      }
      const { extra: _x, gpa, ...base } = input;
      await tx.update(applications).set({
        ...base, gpaCenti: gpa, githubUrl: input.githubUrl ?? null, portfolioUrl: input.portfolioUrl ?? null,
        experience: input.experience ?? null, technologies: input.technologies ?? null, motivation: input.motivation ?? null,
        extra: cleanExtra, transcriptFileId, updatedAt: now,
        ...(reverify ? { studentVerifiedAt: null, studentVerifiedBy: null } : {}),
      }).where(eq(applications.id, app.id));
      const login = githubLogin(input.githubUrl);
      if (login && input.githubUrl !== app.githubUrl) await enqueueJob(tx, "github.fetch", { applicationId: app.id, login }, now);
      await tx.insert(auditLogs).values({ actorId: null, eventId: event.id, action: "application.updated_by_applicant", entity: "application", entityId: app.id,
        data: { transcriptReplaced: !!transcript, reverify } });
    });
  } catch (err) {
    if (storageKey) await store.delete(storageKey).catch(() => undefined);
    throw err;
  }
  return { reverify };
}

const verifyInput = z.object({ verified: z.boolean() });

/** Organizatör transkripti inceleyip öğrenci durumunu onaylar ya da onayı kaldırır (ödev 03; OBS yok). */
export async function setStudentVerified(db: Db, actor: Actor, applicationId: string, raw: z.input<typeof verifyInput>, now = new Date()) {
  const [app] = await db.select({ id: applications.id, eventId: applications.eventId, status: applications.status, transcriptFileId: applications.transcriptFileId })
    .from(applications).where(eq(applications.id, applicationId));
  if (!app) throw new NotFoundError("Aday bulunamadı.");
  if (!can(actor, "application.review", { eventId: app.eventId })) throw new ForbiddenError();
  const input = parse(verifyInput, raw);
  if (input.verified && !app.transcriptFileId) throw new ConflictError("Transkripti olmayan adayın öğrenciliği onaylanamaz.");
  await db.update(applications).set(input.verified ? { studentVerifiedAt: now, studentVerifiedBy: actor.userId } : { studentVerifiedAt: null, studentVerifiedBy: null })
    .where(eq(applications.id, app.id));
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId: app.eventId, action: input.verified ? "application.student_verified" : "application.student_unverified",
    entity: "application", entityId: app.id });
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
