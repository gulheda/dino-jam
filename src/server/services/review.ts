import { and, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { can, type Actor } from "../auth/can";
import type { Db } from "../db/client";
import { applicationReviews, applications, auditLogs, events, githubSnapshots, jobs } from "../db/schema";
import { ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { getEventSettings, type EventSettings } from "./event-settings";
import { githubLogin } from "./github";
import { formatGpa, CATEGORY_LABEL, type ApplicationCategory } from "./application.schema";
import { enqueueJob } from "./jobs";
import { parse } from "./validation";
import { eventColumns } from "./event-columns";

type Criteria = EventSettings["review"]["criteria"];
export type GithubState = "none" | "pending" | "retrying" | "failed" | "ok";
export type CandidateFilter = {
  faculty?: string; classYear?: number; status?: string; priorityOnly?: boolean; category?: ApplicationCategory; minGpaCenti?: number;
  sort?: "total" | "score" | "date" | "gpa";
};

const round1 = (n: number) => Math.round(n * 10) / 10;
const normNo = (s: string) => s.replace(/\s/g, "");

/** Değerlendirici puanı: Σ (puan/10 × ağırlık), 0–100. Eksik kriter 0 sayılır. */
/** GitHub puanı: %70 son 1 yıl katkı (300'de tavan), %30 açık repo (10'da tavan); veri yoksa 0. */
export const githubPoints = (gh: { publicRepos: number; contributionsLastYear: number | null } | null, max: number) =>
  gh ? round1(max * (0.7 * Math.min((gh.contributionsLastYear ?? 0) / 300, 1) + 0.3 * Math.min(gh.publicRepos / 10, 1))) : 0;

export const weighted = (scores: Record<string, number>, criteria: Criteria) =>
  criteria.reduce((sum, c) => sum + ((scores[c.name] ?? 0) / 10) * c.weight, 0);

async function eventOf(db: Db, eventId: string) {
  const [ev] = await db.select(eventColumns).from(events).where(eq(events.id, eventId));
  if (!ev) throw new NotFoundError("Etkinlik bulunamadı.");
  return ev;
}

/** Aday listesi + puan + öncelik + GitHub durumu (FR-04.1–04.4). */
export async function listCandidates(db: Db, actor: Actor, eventId: string, f: CandidateFilter = {}) {
  if (!can(actor, "application.read", { eventId })) throw new ForbiddenError();
  const ev = await eventOf(db, eventId);
  const settings = await getEventSettings(db, eventId);
  const conds = [eq(applications.eventId, eventId)];
  if (f.faculty) conds.push(eq(applications.faculty, f.faculty));
  if (f.classYear) conds.push(eq(applications.classYear, f.classYear));
  if (f.status) conds.push(eq(applications.status, f.status as typeof applications.$inferSelect.status));
  if (f.category) conds.push(eq(applications.category, f.category));
  if (f.minGpaCenti !== undefined) conds.push(gte(applications.gpaCenti, f.minGpaCenti));
  const apps = await db.select({
    id: applications.id, fullName: applications.fullName, studentNo: applications.studentNo, faculty: applications.faculty,
    department: applications.department, classYear: applications.classYear, status: applications.status, githubUrl: applications.githubUrl,
    createdAt: applications.createdAt, email: applications.email, category: applications.category, gpaCenti: applications.gpaCenti,
    emailVerifiedAt: applications.emailVerifiedAt, studentVerifiedAt: applications.studentVerifiedAt,
  }).from(applications).where(and(...conds));
  if (!apps.length) return [];
  const ids = apps.map((a) => a.id);

  const [reviews, snaps, jobRows, rejected] = await Promise.all([
    db.select({ applicationId: applicationReviews.applicationId, scores: applicationReviews.scores }).from(applicationReviews).where(inArray(applicationReviews.applicationId, ids)),
    db.select().from(githubSnapshots).where(inArray(githubSnapshots.applicationId, ids)),
    db.select({ appId: sql<string>`${jobs.payload}->>'applicationId'`, status: jobs.status, attempts: jobs.attempts }).from(jobs)
      .where(and(eq(jobs.type, "github.fetch"), inArray(sql`${jobs.payload}->>'applicationId'`, ids))).orderBy(desc(jobs.createdAt)),
    // AT-03: daha önceki bir yılda aynı öğrenci numarasıyla reddedilmiş başvuru
    db.select({ no: sql<string>`regexp_replace(${applications.studentNo}, '\\s', '', 'g')` }).from(applications)
      .innerJoin(events, eq(events.id, applications.eventId))
      .where(and(lt(events.year, ev.year), eq(applications.status, "rejected"),
        inArray(sql`regexp_replace(${applications.studentNo}, '\\s', '', 'g')`, apps.map((a) => normNo(a.studentNo))))),
  ]);
  const rejectedSet = new Set(rejected.map((r) => r.no));
  const criteria = settings.review.criteria;
  const sel = settings.selection;

  const rows = apps.map((a) => {
    const rs = reviews.filter((r) => r.applicationId === a.id).map((r) => weighted(r.scores, criteria));
    const score = rs.length ? round1(rs.reduce((x, y) => x + y, 0) / rs.length) : null;
    const previousRejection = rejectedSet.has(normNo(a.studentNo));
    const classPriority = sel.priorityClassYears.includes(a.classYear);
    // AGNO katkısı: 4,00 → gpaBonus puan, orantılı; ortalaması olmayan eski kayıt 0 alır.
    const gpaPoints = a.gpaCenti === null ? 0 : round1((a.gpaCenti / 400) * sel.gpaBonus);
    const snap = snaps.find((s) => s.applicationId === a.id) ?? null;
    const ghPoints = githubPoints(snap, sel.githubBonus);
    const bonus = round1((classPriority ? sel.classYearBonus : 0) + (previousRejection ? sel.previousRejectBonus : 0) + gpaPoints + ghPoints);
    const verified = !!a.emailVerifiedAt && !!a.studentVerifiedAt;
    const job = jobRows.find((j) => j.appId === a.id);
    const githubState: GithubState = snap ? "ok" : !job ? "none" : job.status === "failed" ? "failed" : job.attempts > 0 ? "retrying" : "pending";
    const { studentNo: _no, email: _e, ...pub } = a;
    return {
      ...pub, score, reviewCount: rs.length, previousRejection, classPriority, gpaPoints, githubPoints: ghPoints, bonus, verified,
      total: score === null ? null : round1(score + bonus),
      github: snap && { login: snap.login, publicRepos: snap.publicRepos, contributionsLastYear: snap.contributionsLastYear, activeDaysLastYear: snap.activeDaysLastYear, topLanguages: snap.topLanguages, accountCreatedAt: snap.accountCreatedAt },
      githubState,
      _private: { studentNo: a.studentNo, email: a.email },
    };
  });

  const byNull = (x: number | null) => (x === null ? -Infinity : x);
  const sort = f.sort ?? "total";
  rows.sort((p, q) =>
    sort === "date" ? p.createdAt.getTime() - q.createdAt.getTime()
      : sort === "gpa" ? (byNull(q.gpaCenti) - byNull(p.gpaCenti)) || (byNull(q.total) - byNull(p.total))
      : (byNull(sort === "score" ? q.score : q.total) - byNull(sort === "score" ? p.score : p.total)) || p.createdAt.getTime() - q.createdAt.getTime());
  const filtered = f.priorityOnly ? rows.filter((r) => r.classPriority || r.previousRejection) : rows;
  return filtered.map(({ _private: _p, ...r }) => r);
}

/** Aday kartı. Diğer değerlendiricilerin tek tek puanları dönmez (bağımsız puanlama). */
export async function getCandidate(db: Db, actor: Actor, applicationId: string) {
  const [app] = await db.select().from(applications).where(eq(applications.id, applicationId));
  if (!app) throw new NotFoundError("Aday bulunamadı.");
  if (!can(actor, "application.read", { eventId: app.eventId })) throw new ForbiddenError();
  const row = (await listCandidates(db, actor, app.eventId)).find((c) => c.id === app.id)!;
  const [mine] = await db.select({ scores: applicationReviews.scores, note: applicationReviews.note, updatedAt: applicationReviews.updatedAt })
    .from(applicationReviews).where(and(eq(applicationReviews.applicationId, app.id), eq(applicationReviews.reviewerId, actor.userId)));
  const settings = await getEventSettings(db, app.eventId);
  return {
    ...row,
    eventId: app.eventId, studentNo: app.studentNo, email: app.email, phone: app.phone, motivation: app.motivation,
    portfolioUrl: app.portfolioUrl, experience: app.experience, technologies: app.technologies, updatedAt: app.updatedAt,
    extra: app.extra, transcriptFileId: app.transcriptFileId,
    criteria: settings.review.criteria, myReview: mine ?? null, canReview: can(actor, "application.review", { eventId: app.eventId }),
  };
}

const reviewInput = z.object({ scores: z.record(z.string(), z.coerce.number()), note: z.string().trim().max(1000).optional().transform((v) => v || null) });

/** Bağımsız puan (FR-04.2). Kriter seti ayardan; her kriter 0–10 tam sayı. İlk puanla durum "incelemede". */
export async function saveReview(db: Db, actor: Actor, applicationId: string, raw: { scores: Record<string, unknown>; note?: string | null }) {
  const [app] = await db.select({ id: applications.id, eventId: applications.eventId, status: applications.status }).from(applications).where(eq(applications.id, applicationId));
  if (!app) throw new NotFoundError("Aday bulunamadı.");
  if (!can(actor, "application.review", { eventId: app.eventId })) throw new ForbiddenError();
  const input = parse(reviewInput, raw);
  const criteria = (await getEventSettings(db, app.eventId)).review.criteria;
  const fields: Record<string, string[]> = {};
  const scores: Record<string, number> = {};
  for (const c of criteria) {
    const v = input.scores[c.name];
    if (v === undefined || !Number.isInteger(v) || v < 0 || v > 10) fields[c.name] = ["0 ile 10 arasında tam sayı gir."];
    else scores[c.name] = v;
  }
  if (Object.keys(fields).length) throw new ValidationError("Puanlarda düzeltilmesi gereken alanlar var.", fields);

  await db.transaction(async (tx) => {
    await tx.insert(applicationReviews).values({ applicationId, reviewerId: actor.userId, scores, note: input.note })
      .onConflictDoUpdate({ target: [applicationReviews.applicationId, applicationReviews.reviewerId], set: { scores, note: input.note, updatedAt: new Date() } });
    if (app.status === "submitted") await tx.update(applications).set({ status: "under_review" }).where(eq(applications.id, applicationId));
  });
}

/**
 * Asil/yedek listesi (FR-04.5): puanlanmış, e-postası ve öğrenciliği doğrulanmış, sonuçlanmamış adaylar.
 * Kategori kontenjanı tanımlıysa asil liste her kategoride kendi kontenjanı kadardır (ödev 02); yedek liste toplam puana göre.
 */
export async function buildShortlist(db: Db, actor: Actor, eventId: string) {
  const all = await listCandidates(db, actor, eventId);
  const ev = await eventOf(db, eventId);
  const { waitlistSize } = (await getEventSettings(db, eventId)).selection;
  const open = all.filter((c) => c.status === "submitted" || c.status === "under_review");
  const scored = open.filter((c) => c.total !== null);
  const ranked = scored.filter((c) => c.verified);
  const byCategory = ev.programmerQuota !== null && ev.designerQuota !== null;
  let primary: typeof ranked;
  if (byCategory) {
    const pick = (cat: ApplicationCategory, n: number) => ranked.filter((c) => c.category === cat).slice(0, n);
    const chosen = new Set([...pick("programmer", ev.programmerQuota!), ...pick("designer", ev.designerQuota!)].map((c) => c.id));
    primary = ranked.filter((c) => chosen.has(c.id));
  } else primary = ranked.slice(0, ev.quota);
  const inPrimary = new Set(primary.map((c) => c.id));
  return {
    quota: ev.quota, programmerQuota: ev.programmerQuota, designerQuota: ev.designerQuota, waitlistSize,
    primary, waitlist: ranked.filter((c) => !inPrimary.has(c.id)).slice(0, waitlistSize),
    unreviewed: open.length - scored.length, unverified: scored.length - ranked.length,
  };
}

/** Excel'in formül olarak çalıştıracağı hücreleri etkisizleştirir ve CSV için kaçışlar. */
export function csvCell(v: string | number | null) {
  let s = v === null ? "" : typeof v === "number" ? String(v).replace(".", ",") : v;
  // Saf sayı (ör. "-62,50") formül olamaz; Excel'de sayı kalsın.
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(,\d+)?$/.test(s)) s = `'${s}`;
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Excel uyumlu CSV: UTF-8 BOM, ";" ayraç, CRLF. Dışa aktarma denetime yazılır. */
export async function shortlistCsv(db: Db, actor: Actor, eventId: string) {
  const list = await buildShortlist(db, actor, eventId);
  const apps = await db.select({ id: applications.id, studentNo: applications.studentNo, email: applications.email }).from(applications)
    .where(inArray(applications.id, [...list.primary, ...list.waitlist].map((c) => c.id).concat("00000000-0000-0000-0000-000000000000")));
  const priv = new Map(apps.map((a) => [a.id, a]));
  const header = ["Liste", "Sıra", "Ad soyad", "Öğrenci no", "E-posta", "Kategori", "Fakülte", "Bölüm", "Sınıf", "AGNO", "Puan", "Bonus", "Toplam", "Önceki ret"];
  const lines = [header.join(";")];
  for (const [label, rows] of [["Asil", list.primary], ["Yedek", list.waitlist]] as const) {
    rows.forEach((c, i) => {
      const p = priv.get(c.id)!;
      lines.push([label, i + 1, c.fullName, p.studentNo, p.email, CATEGORY_LABEL[c.category], c.faculty, c.department, c.classYear, formatGpa(c.gpaCenti), c.score, c.bonus, c.total, c.previousRejection ? "Evet" : "Hayır"]
        .map((v) => csvCell(v as string | number | null)).join(";"));
    });
  }
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "application.exported", entity: "event", entityId: eventId,
    data: { primary: list.primary.length, waitlist: list.waitlist.length } });
  return "﻿" + lines.join("\r\n") + "\r\n";
}

/**
 * "GitHub verilerini yenile": anlık görüntüsü olmayan adayların işini şimdiye çeker.
 * İşi yoksa açar, başarısız olanı sıfırlar. Döndürdüğü: sıraya giren aday sayısı.
 */
export async function requeueGithub(db: Db, actor: Actor, eventId: string, now = new Date()) {
  if (!can(actor, "application.read", { eventId })) throw new ForbiddenError();
  const apps = await db.select({ id: applications.id, url: applications.githubUrl }).from(applications)
    .leftJoin(githubSnapshots, eq(githubSnapshots.applicationId, applications.id))
    .where(and(eq(applications.eventId, eventId), sql`${applications.githubUrl} IS NOT NULL`, sql`${githubSnapshots.applicationId} IS NULL`));
  let n = 0;
  for (const a of apps) {
    const login = githubLogin(a.url);
    if (!login) continue;
    const touched = await db.update(jobs).set({ status: "pending", attempts: 0, lastError: null, runAt: now, updatedAt: now })
      .where(and(eq(jobs.type, "github.fetch"), sql`${jobs.payload}->>'applicationId' = ${a.id}`, inArray(jobs.status, ["pending", "failed"])))
      .returning({ id: jobs.id });
    if (touched.length === 0) await enqueueJob(db, "github.fetch", { applicationId: a.id, login }, now);
    n++;
  }
  return n;
}
