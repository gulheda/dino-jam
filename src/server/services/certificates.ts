import { randomInt } from "node:crypto";
import { and, asc, desc, eq, inArray, isNotNull, isNull, lte } from "drizzle-orm";
import { can, type Actor } from "../auth/can";
import type { Db } from "../db/client";
import { auditLogs, certificates, eventRoleAssignments, events, games, juryScores, sessionInstructors, teamMembers, trainingSessions, users } from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { buildCertificatePdf } from "../files/certificate-pdf";
import { CERTIFICATE_KINDS, CERTIFICATE_TITLE, CODE_ALPHABET, normalizeCode, renderTemplate, verifyPath, type CertificateKind } from "@/lib/certificates";
import { participantRates } from "./attendance";
import { getEventSettings } from "./event-settings";
import { computeResults } from "./jury";
import { issueInput, revokeInput } from "./certificates.schema";
import { parse } from "./validation";

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

/** Belge numarası: DJ + yılın son iki hanesi + 8 rastgele karakter (32⁸ olasılık; tahminle bulunamaz). */
export function newCode(year: number) {
  const r = () => Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
  return `DJ${String(year % 100).padStart(2, "0")}-${r()}-${r()}`;
}

type Candidate = { userId: string; fullName: string; kind: CertificateKind; scope: string; awardId: string | null; detail: string };

async function eventOf(db: Db, eventId: string) {
  if (!isUuid(eventId)) throw new NotFoundError("Etkinlik bulunamadı.");
  const [e] = await db.select({ id: events.id, name: events.name, year: events.year, status: events.status, resultsRevealAt: events.resultsRevealAt, certificatesIssuedAt: events.certificatesIssuedAt })
    .from(events).where(eq(events.id, eventId));
  if (!e) throw new NotFoundError("Etkinlik bulunamadı.");
  return e;
}

/** Koşulu sağlayan herkes (FR-16.1). Belgesi olup olmadığına bakmaz. */
async function candidates(db: Db, eventId: string, now: Date): Promise<Candidate[]> {
  const e = await eventOf(db, eventId);
  const { certificates: rule } = await getEventSettings(db, eventId);
  const out: Candidate[] = [];

  // Katılım: devam eşiği + (isteğe bağlı) kesinleşmiş oyun.
  const rates = await participantRates(db, eventId, now);
  const submitted = new Set((await db.select({ userId: teamMembers.userId }).from(teamMembers)
    .innerJoin(games, eq(games.teamId, teamMembers.teamId))
    .where(and(eq(teamMembers.eventId, eventId), isNotNull(games.finalVersionId), inArray(games.status, ["submitted", "published"])))).map((r) => r.userId));
  for (const [userId, r] of rates) {
    const attended = rule.minAttendancePercent === 0 || (r.rate !== null && r.rate >= rule.minAttendancePercent);
    if (attended && (!rule.requireSubmission || submitted.has(userId))) out.push({ userId, fullName: r.fullName, kind: "participation", scope: "", awardId: null, detail: "" });
  }

  // Ödül: sonuçlar açıklandıysa kazanan oyunun takımındaki herkes, her ödül için.
  if (e.resultsRevealAt && e.resultsRevealAt <= now) {
    const res = await computeResults(db, eventId);
    const gameIds = [...new Set(res.awards.flatMap((a) => a.winners.map((w) => w.gameId)))];
    const members = gameIds.length ? await db.select({ gameId: games.id, userId: users.id, fullName: users.fullName }).from(games)
      .innerJoin(teamMembers, eq(teamMembers.teamId, games.teamId)).innerJoin(users, eq(users.id, teamMembers.userId)).where(inArray(games.id, gameIds)) : [];
    for (const a of res.awards) for (const w of a.winners) for (const m of members.filter((x) => x.gameId === w.gameId)) {
      out.push({ userId: m.userId, fullName: m.fullName, kind: "award", scope: a.id, awardId: a.id, detail: `${a.name} · ${w.title}` });
    }
  }

  // Eğitmen: bitmiş en az bir oturumda eğitmen.
  const ended = and(eq(trainingSessions.eventId, eventId), lte(trainingSessions.endsAt, now));
  const taught = new Set([
    ...(await db.select({ u: sessionInstructors.userId }).from(sessionInstructors).innerJoin(trainingSessions, eq(trainingSessions.id, sessionInstructors.sessionId)).where(ended)).map((r) => r.u),
    ...(await db.select({ u: trainingSessions.instructorId }).from(trainingSessions).where(and(ended, isNotNull(trainingSessions.instructorId)))).map((r) => r.u!),
  ]);
  // Jüri: en az bir gönderilmiş puan.
  const judged = new Set((await db.select({ u: juryScores.juryId }).from(juryScores).where(and(eq(juryScores.eventId, eventId), eq(juryScores.status, "submitted")))).map((r) => r.u));
  const staff = await db.select({ userId: users.id, fullName: users.fullName, role: eventRoleAssignments.role }).from(eventRoleAssignments)
    .innerJoin(users, eq(users.id, eventRoleAssignments.userId))
    .where(and(eq(eventRoleAssignments.eventId, eventId), inArray(eventRoleAssignments.role, ["instructor", "assistant_instructor", "jury"])))
    .orderBy(asc(eventRoleAssignments.role));
  const seenInstructor = new Set<string>();
  for (const s of staff) {
    if (s.role === "jury" && judged.has(s.userId)) out.push({ userId: s.userId, fullName: s.fullName, kind: "jury", scope: "", awardId: null, detail: "Jüri üyesi" });
    if (s.role !== "jury" && taught.has(s.userId) && !seenInstructor.has(s.userId)) {
      seenInstructor.add(s.userId);
      out.push({ userId: s.userId, fullName: s.fullName, kind: "instructor", scope: "", awardId: null, detail: s.role === "instructor" ? "Eğitmen" : "Yardımcı eğitmen" });
    }
  }
  return out;
}

const key = (c: { userId: string; kind: string; scope: string }) => `${c.userId}|${c.kind}|${c.scope}`;

/** Daha önce hiç belgesi olmayan (geçerli ya da iptal) adaylar. İptal edilen belge kendiliğinden geri gelmez. */
async function pending(db: Db, eventId: string, now: Date) {
  const all = await candidates(db, eventId, now);
  const had = new Set((await db.select({ userId: certificates.userId, kind: certificates.kind, scope: certificates.scope }).from(certificates).where(eq(certificates.eventId, eventId))).map(key));
  return all.filter((c) => !had.has(key(c)));
}

type CertRule = Awaited<ReturnType<typeof getEventSettings>>["certificates"];

/** Etkinliğin şablonu: boş alan varsayılan başlık ve cümleyi kullanır. */
function applyTemplate(rule: CertRule, kind: CertificateKind, eventName: string, detail: string) {
  const title = rule[`${kind}Title`] || CERTIFICATE_TITLE[kind];
  const tpl = rule[`${kind}Text`];
  return { title, body: tpl ? renderTemplate(tpl, { eventName, detail }) : null };
}

async function insertCertificates(db: Db, eventId: string, list: Candidate[], issuedBy: string | null, now: Date) {
  if (!list.length) return [];
  const e = await eventOf(db, eventId);
  const { certificates: rule } = await getEventSettings(db, eventId);
  // Kısmi benzersiz indeks eş zamanlı iki tanımlamada çift kaydı engeller.
  return db.insert(certificates).values(list.map((c) => ({
    eventId, userId: c.userId, kind: c.kind, scope: c.scope, awardId: c.awardId, code: newCode(e.year),
    holderName: c.fullName, eventName: e.name, ...applyTemplate(rule, c.kind, e.name, c.detail), detail: c.detail,
    signerName: rule.signerName, signerTitle: rule.signerTitle, issuedAt: now, issuedBy,
  }))).onConflictDoNothing().returning({ id: certificates.id, code: certificates.code, kind: certificates.kind });
}

// ── Organizatör (SCR-18c) ──────────────────────────────────

export async function listCertificatesAdmin(db: Db, actor: Actor, eventId: string, now = new Date()) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const e = await eventOf(db, eventId);
  const rows = await db.select().from(certificates).where(eq(certificates.eventId, eventId)).orderBy(desc(certificates.issuedAt), asc(certificates.holderName));
  const waiting = await pending(db, eventId, now);
  const people = await db.selectDistinct({ userId: users.id, fullName: users.fullName, role: eventRoleAssignments.role }).from(eventRoleAssignments)
    .innerJoin(users, eq(users.id, eventRoleAssignments.userId))
    .where(and(eq(eventRoleAssignments.eventId, eventId), inArray(eventRoleAssignments.role, ["participant", "instructor", "assistant_instructor", "jury"])))
    .orderBy(asc(users.fullName));
  return {
    event: e, rule: (await getEventSettings(db, eventId)).certificates, rows, pending: waiting, people,
    summary: { valid: rows.filter((r) => !r.revokedAt).length, revoked: rows.filter((r) => r.revokedAt).length, pending: waiting.length },
  };
}

/** "Koşulu sağlayanlara tanımla". */
export async function issueEligible(db: Db, actor: Actor, eventId: string, now = new Date()) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const e = await eventOf(db, eventId);
  if (e.status === "archived") throw new ConflictError("Arşivlenmiş etkinlikte belge tanımlanamaz.");
  const rows = await insertCertificates(db, eventId, await pending(db, eventId, now), actor.userId, now);
  if (rows.length) await db.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "certificate.auto_issued", entity: "event", entityId: eventId, data: { count: rows.length } });
  return { issued: rows.length };
}

/** Elle tanımlama ya da iptalden sonra yeniden düzenleme. Koşul aranmaz; kişinin ilgili rolü aranır. */
export async function issueCertificate(db: Db, actor: Actor, eventId: string, raw: unknown, now = new Date()) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const input = parse(issueInput, raw, "Belgede düzeltilmesi gereken alanlar var.");
  const e = await eventOf(db, eventId);
  if (e.status === "archived") throw new ConflictError("Arşivlenmiş etkinlikte belge tanımlanamaz.");
  const roles = { participation: ["participant"], instructor: ["instructor", "assistant_instructor"], jury: ["jury"] } as const;
  const [p] = await db.select({ fullName: users.fullName, role: eventRoleAssignments.role }).from(eventRoleAssignments).innerJoin(users, eq(users.id, eventRoleAssignments.userId))
    .where(and(eq(eventRoleAssignments.eventId, eventId), eq(eventRoleAssignments.userId, input.userId), inArray(eventRoleAssignments.role, [...roles[input.kind]])));
  if (!p) throw new ValidationError("Bu kişinin etkinlikte bu belgeye uygun rolü yok.", { userId: ["Kişinin etkinlikteki rolü bu belge türüne uymuyor."] });
  const detail = input.kind === "jury" ? "Jüri üyesi" : input.kind === "instructor" ? (p.role === "instructor" ? "Eğitmen" : "Yardımcı eğitmen") : "";
  const [row] = await insertCertificates(db, eventId, [{ userId: input.userId, fullName: p.fullName, kind: input.kind, scope: "", awardId: null, detail }], actor.userId, now);
  if (!row) throw new ConflictError("Bu kişinin bu türde geçerli bir belgesi zaten var.");
  await db.insert(auditLogs).values({ actorId: actor.userId, eventId, action: "certificate.issued", entity: "certificate", entityId: row.id, data: { kind: input.kind, code: row.code } });
  return { id: row.id, code: row.code };
}

export async function revokeCertificate(db: Db, actor: Actor, id: string, raw: unknown, now = new Date()) {
  if (!isUuid(id)) throw new NotFoundError("Belge bulunamadı.");
  const [c] = await db.select({ id: certificates.id, eventId: certificates.eventId, code: certificates.code }).from(certificates).where(eq(certificates.id, id));
  if (!c) throw new NotFoundError("Belge bulunamadı.");
  if (!can(actor, "event.manage", { eventId: c.eventId })) throw new ForbiddenError();
  const { reason } = parse(revokeInput, raw, "İptal gerekçesi gerekli.");
  const done = await db.transaction(async (tx) => {
    const [r] = await tx.update(certificates).set({ revokedAt: now, revokedBy: actor.userId, revokeReason: reason })
      .where(and(eq(certificates.id, id), isNull(certificates.revokedAt))).returning({ id: certificates.id });
    if (!r) return false;
    // Gerekçe kişisel bilgi içerebilir; denetime yalnızca numara yazılır.
    await tx.insert(auditLogs).values({ actorId: actor.userId, eventId: c.eventId, action: "certificate.revoked", entity: "certificate", entityId: id, data: { code: c.code } });
    return true;
  });
  if (!done) throw new ConflictError("Bu belge zaten iptal edilmiş.");
}

// ── Oyuncu (SCR-18b) ───────────────────────────────────────

export async function myCertificates(db: Db, actor: Actor) {
  return db.select({
    id: certificates.id, code: certificates.code, kind: certificates.kind, title: certificates.title, detail: certificates.detail, eventName: certificates.eventName,
    issuedAt: certificates.issuedAt, revokedAt: certificates.revokedAt,
  }).from(certificates).where(eq(certificates.userId, actor.userId)).orderBy(desc(certificates.issuedAt));
}

// ── Herkese açık doğrulama (SCR-18a) ───────────────────────

export type VerifyResult =
  | { status: "not_found"; code: string | null }
  | { status: "valid" | "revoked"; code: string; certificate: { code: string; kind: CertificateKind; title: string; detail: string; body: string | null; holderName: string; eventName: string; signerName: string; signerTitle: string; issuedAt: Date; revokedAt: Date | null } };

/**
 * Bilinçli olarak can() yok: belge numarası taşıyıcı anahtardır ve doğrulama herkese açıktır (FR-16.1).
 * Yalnızca belgede yazan dondurulmuş metin döner; iptal gerekçesi, e-posta ve kimlikler dönmez.
 */
export async function verifyCertificate(db: Db, rawCode: string): Promise<VerifyResult> {
  const code = normalizeCode(rawCode);
  if (!code) return { status: "not_found", code: null };
  const [c] = await db.select({
    code: certificates.code, kind: certificates.kind, title: certificates.title, detail: certificates.detail, body: certificates.body, holderName: certificates.holderName, eventName: certificates.eventName,
    signerName: certificates.signerName, signerTitle: certificates.signerTitle, issuedAt: certificates.issuedAt, revokedAt: certificates.revokedAt,
  }).from(certificates).where(eq(certificates.code, code));
  if (!c) return { status: "not_found", code };
  return { status: c.revokedAt ? "revoked" : "valid", code, certificate: c };
}

/** PDF: yalnızca geçerli belge. İptal edilmişse ConflictError (route 410 döner). */
export async function certificatePdf(db: Db, rawCode: string, origin: string) {
  const v = await verifyCertificate(db, rawCode);
  if (v.status === "not_found") throw new NotFoundError("Belge bulunamadı.");
  if (v.status === "revoked") throw new ConflictError("Bu belge iptal edildi; PDF indirilemez.");
  const c = v.certificate;
  return { code: c.code, bytes: buildCertificatePdf({ ...c, verifyUrl: `${origin.replace(/\/$/, "")}${verifyPath(c.code)}` }) };
}

/** Şablon ön izlemesi (ödev 16): kayıtlı ayarlarla örnek adlı, numarasız PDF. Yalnızca etkinliği yöneten. */
export async function certificatePreviewPdf(db: Db, actor: Actor, eventId: string, rawKind: string, origin: string) {
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  const kind = (CERTIFICATE_KINDS as string[]).includes(rawKind) ? (rawKind as CertificateKind) : "participation";
  const e = await eventOf(db, eventId);
  const { certificates: rule } = await getEventSettings(db, eventId);
  const detail = { participation: "", award: "Birincilik · Örnek Oyun", instructor: "Eğitmen", jury: "Jüri üyesi" }[kind];
  return buildCertificatePdf({
    kind, code: "ÖRNEK", holderName: "Ad Soyad (örnek)", eventName: e.name, detail, ...applyTemplate(rule, kind, e.name, detail),
    signerName: rule.signerName, signerTitle: rule.signerTitle, issuedAt: new Date(), verifyUrl: `${origin.replace(/\/$/, "")}/sertifika`,
  });
}

// ── Zamanlayıcı ────────────────────────────────────────────

/** Sonuçları açıklanmış yayındaki etkinliklerde koşulu sağlayanlara bir kez tanımlar. Sonrası organizatörün düğmesiyle. */
export async function autoIssueCertificates(db: Db, now = new Date()) {
  const due = await db.select({ id: events.id }).from(events)
    .where(and(eq(events.status, "published"), isNull(events.certificatesIssuedAt), isNotNull(events.resultsRevealAt), lte(events.resultsRevealAt, now)));
  let total = 0;
  for (const d of due) {
    const [claimed] = await db.update(events).set({ certificatesIssuedAt: now }).where(and(eq(events.id, d.id), isNull(events.certificatesIssuedAt))).returning({ id: events.id });
    if (!claimed) continue;
    const rows = await insertCertificates(db, d.id, await pending(db, d.id, now), null, now);
    if (rows.length) await db.insert(auditLogs).values({ actorId: null, eventId: d.id, action: "certificate.auto_issued", entity: "event", entityId: d.id, data: { count: rows.length } });
    total += rows.length;
  }
  return total;
}
