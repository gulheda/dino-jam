import { and, count, eq, ne, sql } from "drizzle-orm";
import { APP_STATUS } from "@/lib/application-status";
import type { Actor } from "../auth/can";
import { can } from "../auth/can";
import type { Db } from "../db/client";
import {
  applications, auditLogs, eventRoleAssignments, events, games, juryScores, payouts, teams, trainingSessions, workLogs,
} from "../db/schema";
import { ForbiddenError, NotFoundError } from "../errors";
import { participantRates } from "./attendance";
import { budgetTotals } from "./budget";
import { getEventSettings } from "./event-settings";
import { listManagedEvents } from "./event-admin";

/**
 * Kontrol odası raporları (FR-19.1, SCR-20). Yalnızca toplu sayılar: kişi düzeyinde satır yok
 * (ad, e-posta, öğrenci no). Ücret toplamları organizatör/admin'e açıktır (event.manage).
 */

const n = async (q: Promise<{ n: number }[]>) => Number((await q)[0]?.n ?? 0);
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

async function buildEventReport(db: Db, eventId: string, now: Date) {
  const [e] = await db.select({ id: events.id, name: events.name, slug: events.slug, year: events.year, quota: events.quota, status: events.status, resultsRevealAt: events.resultsRevealAt })
    .from(events).where(eq(events.id, eventId));
  if (!e) throw new NotFoundError("Etkinlik bulunamadı.");

  const [byStatus, byFaculty, byClass, sessions, settings, rates, pay, work, instructors, teamsN, submittedN, publishedN, jurorsN, sheetsN, money] = await Promise.all([
    db.select({ k: applications.status, n: count() }).from(applications).where(eq(applications.eventId, e.id)).groupBy(applications.status),
    db.select({ k: applications.faculty, n: count() }).from(applications).where(eq(applications.eventId, e.id)).groupBy(applications.faculty),
    db.select({ k: applications.classYear, n: count() }).from(applications).where(eq(applications.eventId, e.id)).groupBy(applications.classYear),
    db.select({ endsAt: trainingSessions.endsAt }).from(trainingSessions).where(eq(trainingSessions.eventId, e.id)),
    getEventSettings(db, e.id),
    participantRates(db, e.id, now),
    db.select({ status: payouts.status, total: sql<number>`coalesce(sum(${payouts.amountKurus}), 0)::int` }).from(payouts).where(eq(payouts.eventId, e.id)).groupBy(payouts.status),
    db.select({ status: workLogs.status, minutes: sql<number>`coalesce(sum(${workLogs.minutes}), 0)::int` }).from(workLogs)
      .innerJoin(trainingSessions, eq(trainingSessions.id, workLogs.sessionId)).where(eq(trainingSessions.eventId, e.id)).groupBy(workLogs.status),
    n(db.select({ n: sql<number>`count(distinct ${workLogs.userId})::int` }).from(workLogs).innerJoin(trainingSessions, eq(trainingSessions.id, workLogs.sessionId)).where(eq(trainingSessions.eventId, e.id))),
    n(db.select({ n: count() }).from(teams).where(eq(teams.eventId, e.id))),
    n(db.select({ n: count() }).from(games).where(and(eq(games.eventId, e.id), ne(games.status, "draft")))),
    n(db.select({ n: count() }).from(games).where(and(eq(games.eventId, e.id), eq(games.status, "published")))),
    n(db.select({ n: count() }).from(eventRoleAssignments).where(and(eq(eventRoleAssignments.eventId, e.id), eq(eventRoleAssignments.role, "jury")))),
    n(db.select({ n: count() }).from(juryScores).where(and(eq(juryScores.eventId, e.id), eq(juryScores.status, "submitted")))),
    budgetTotals(db, e.id),
  ]);

  const statusCount = Object.fromEntries(Object.keys(APP_STATUS).map((k) => [k, byStatus.find((r) => r.k === k)?.n ?? 0])) as Record<string, number>;
  const appsTotal = Object.values(statusCount).reduce((a, b) => a + b, 0);
  const rated = [...rates.values()].filter((r) => r.rate !== null);
  const threshold = settings.attendance.thresholdPercent;
  const payOf = (s: string) => pay.find((p) => p.status === s)?.total ?? 0;
  const minOf = (s: string) => work.find((w) => w.status === s)?.minutes ?? 0;

  return {
    event: { id: e.id, name: e.name, slug: e.slug, year: e.year, status: e.status },
    applications: {
      total: appsTotal, quota: e.quota, confirmed: statusCount.confirmed ?? 0,
      byStatus: statusCount,
      byFaculty: byFaculty.map((r) => ({ label: r.k, n: r.n })).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, "tr")),
      byClassYear: byClass.map((r) => ({ label: `${r.k}. sınıf`, n: r.n })).sort((a, b) => a.label.localeCompare(b.label, "tr")),
    },
    attendance: {
      sessions: sessions.length, ended: sessions.filter((s) => s.endsAt <= now).length, threshold,
      participants: rates.size,
      average: rated.length ? Math.round(rated.reduce((a, r) => a + r.rate!, 0) / rated.length) : null,
      belowThreshold: rated.filter((r) => r.rate! < threshold).length,
    },
    budget: {
      approvedKurus: payOf("approved"), paidKurus: payOf("paid"), totalKurus: payOf("approved") + payOf("paid"),
      approvedMinutes: minOf("approved"), pendingMinutes: minOf("pending"), instructors,
      // FEAT-21: gelir, tüm gider kalemleri ve bakiye (FR-17.1)
      sponsorCashKurus: money.sponsorCashKurus, incomeKurus: money.incomeKurus, expenseKurus: money.expenseKurus,
      balanceKurus: money.balanceKurus, perParticipantKurus: money.perParticipantKurus,
      income: money.income, costLines: money.costLines.map(({ key, label, kurus }) => ({ key, label, kurus })), inKind: money.inKind,
    },
    submissions: { teams: teamsN, submitted: submittedN, published: publishedN },
    jury: {
      jurors: jurorsN, expected: jurorsN * submittedN, submitted: sheetsN,
      revealed: !!e.resultsRevealAt && now >= e.resultsRevealAt,
    },
  };
}

export type EventReport = Awaited<ReturnType<typeof buildEventReport>>;

export async function eventReport(db: Db, actor: Actor, eventId: string, now = new Date()) {
  if (!isUuid(eventId)) throw new NotFoundError("Etkinlik bulunamadı.");
  if (!can(actor, "event.manage", { eventId })) throw new ForbiddenError();
  return buildEventReport(db, eventId, now);
}

/** Yıllar arası karşılaştırma: kişinin yönettiği her etkinlik tek satır (yıla göre azalan). */
export async function crossYearReport(db: Db, actor: Actor, now = new Date()) {
  const list = await listManagedEvents(db, actor);
  if (!list.length && !actor.roles.some((r) => r.role === "organizer" || r.role === "admin")) throw new ForbiddenError();
  return Promise.all(list.map((e) => buildEventReport(db, e.id, now)));
}

// ── Dışa aktarma tabloları ──────────────────────────────────

export type Cell = string | number | null;
export type Table = { title: string; header: string[]; rows: Cell[][] };

const tl = (kurus: number) => Math.round(kurus) / 100;
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null);

export function reportTables(r: EventReport): Table[] {
  const t = (title: string, rows: Cell[][]): Table => ({ title, header: ["Gösterge", "Değer"], rows });
  return [
    t("Özet", [
      ["Etkinlik", r.event.name], ["Yıl", r.event.year], ["Başvuru", r.applications.total], ["Kontenjan", r.applications.quota],
      ["Onaylanan katılımcı", r.applications.confirmed], ["Ortalama devam (%)", r.attendance.average],
      ["Teslim edilen oyun", r.submissions.submitted], ["Jüri formu (gönderilen / beklenen)", `${r.jury.submitted} / ${r.jury.expected}`],
      ["Toplam hakediş (TL)", tl(r.budget.totalKurus)], ["Toplam gelir (TL)", tl(r.budget.incomeKurus)],
      ["Toplam gider (TL)", tl(r.budget.expenseKurus)], ["Bakiye (TL)", tl(r.budget.balanceKurus)],
    ]),
    t("Başvuru", [
      ...Object.entries(r.applications.byStatus).map(([k, v]): Cell[] => [`Durum: ${APP_STATUS[k]?.[1] ?? k}`, v]),
      ...r.applications.byFaculty.map((f): Cell[] => [`Fakülte: ${f.label}`, f.n]),
      ...r.applications.byClassYear.map((c): Cell[] => [`Sınıf: ${c.label}`, c.n]),
    ]),
    t("Devam", [
      ["Oturum", r.attendance.sessions], ["Biten oturum", r.attendance.ended], ["Katılımcı", r.attendance.participants],
      ["Devam eşiği (%)", r.attendance.threshold], ["Ortalama devam (%)", r.attendance.average], ["Eşik altı katılımcı", r.attendance.belowThreshold],
    ]),
    t("Teslim", [["Takım", r.submissions.teams], ["Teslim edilen oyun", r.submissions.submitted], ["Yayındaki oyun", r.submissions.published]]),
    t("Jüri", [
      ["Jüri üyesi", r.jury.jurors], ["Beklenen form", r.jury.expected], ["Gönderilen form", r.jury.submitted],
      ["İlerleme (%)", pct(r.jury.submitted, r.jury.expected)], ["Sonuçlar açıklandı", r.jury.revealed ? "Evet" : "Hayır"],
    ]),
    t("Bütçe", [
      ["Eğitmen", r.budget.instructors], ["Onaylı saat", Math.round(r.budget.approvedMinutes / 6) / 10], ["Onay bekleyen saat", Math.round(r.budget.pendingMinutes / 6) / 10],
      ["Ödenen hakediş (TL)", tl(r.budget.paidKurus)], ["Ödenecek hakediş (TL)", tl(r.budget.approvedKurus)], ["Toplam hakediş (TL)", tl(r.budget.totalKurus)],
      ["Sponsor nakit katkısı (TL)", tl(r.budget.sponsorCashKurus)],
      ...r.budget.income.map((i): Cell[] => [`Gelir: ${i.label} (TL)`, tl(i.kurus)]),
      ["Toplam gelir (TL)", tl(r.budget.incomeKurus)], ["Toplam gider (TL)", tl(r.budget.expenseKurus)], ["Bakiye (TL)", tl(r.budget.balanceKurus)],
      ["Katılımcı başına maliyet (TL)", r.budget.perParticipantKurus === null ? null : tl(r.budget.perParticipantKurus)],
    ]),
    {
      title: "Maliyet kalemleri", header: ["Kalem", "Tutar (TL)", "Pay (%)"],
      rows: r.budget.costLines.map((l): Cell[] => [l.label, tl(l.kurus), pct(l.kurus, r.budget.expenseKurus)]),
    },
    ...(r.budget.inKind.length ? [{ title: "Ayni destekler", header: ["Kaynak", "Destek"], rows: r.budget.inKind.map((k): Cell[] => [k.source, k.what]) }] : []),
  ];
}

export function crossYearTables(list: EventReport[]): Table[] {
  return [{
    title: "Yıllar arası",
    header: ["Yıl", "Etkinlik", "Başvuru", "Onaylanan", "Devam (%)", "Takım", "Teslim edilen oyun", "Jüri ilerlemesi (%)", "Hakediş (TL)", "Gelir (TL)", "Gider (TL)"],
    rows: list.map((r) => [r.event.year, r.event.name, r.applications.total, r.applications.confirmed, r.attendance.average,
      r.submissions.teams, r.submissions.submitted, pct(r.jury.submitted, r.jury.expected), tl(r.budget.totalKurus), tl(r.budget.incomeKurus), tl(r.budget.expenseKurus)]),
  }];
}

export async function auditExport(db: Db, actor: Actor, eventId: string | null, format: string, tables: Table[]) {
  await db.insert(auditLogs).values({
    actorId: actor.userId, eventId, action: "report.exported", entity: eventId ? "event" : "report", entityId: eventId,
    data: { format, rows: tables.reduce((a, t) => a + t.rows.length, 0) },
  });
}

