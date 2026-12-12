import { inflateSync } from "node:zlib";
import { strFromU8, unzipSync } from "fflate";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { applications, auditLogs, attendance, payouts, trainingSessions, workLogs } from "@/server/db/schema";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { toCsv, toPdf, toXlsx } from "@/server/files/report-export";
import { loadActor } from "@/server/services/auth";
import { saveJuryScore } from "@/server/services/jury";
import { crossYearReport, crossYearTables, eventReport, reportTables } from "@/server/services/reports";
import { freshDb, makeUser } from "../helpers";
import { AFTER, DURING, juryFixture } from "../jury-fixture";

const sc = (e: number) => ({ "Eğlence": e, "Tema uyumu": e, "Görsel ve ses": e, "Teknik": e });

describe("kontrol odası raporları (FR-19.1)", () => {
  let db: Db; let f: Awaited<ReturnType<typeof juryFixture>>; let instructor: Actor;

  beforeAll(async () => {
    db = await freshDb();
    f = await juryFixture(db, "rp", { teamCount: 3, juryCount: 2, finalize: 2 });
    // Sentetik başvurular: 5 kişi, iki fakülte; biri formül gibi başlayan fakülte adıyla (CSV enjeksiyonu denemesi)
    const apps = [
      ["Mühendislik Fakültesi", 2, "confirmed"], ["Mühendislik Fakültesi", 3, "confirmed"], ["Mühendislik Fakültesi", 2, "rejected"],
      ["Güzel Sanatlar Fakültesi", 1, "waitlisted"], ["=HYPERLINK(\"x\")", 4, "submitted"],
    ] as const;
    await db.insert(applications).values(apps.map(([faculty, classYear, status], i) => ({
      eventId: f.ev, studentNo: `20200000${i}`, fullName: `Gizli Aday ${i}`, email: `gizli${i}@ogr.balikesir.edu.tr`, phone: "+90 555 000 0000",
      faculty, department: "Bölüm", classYear, motivation: "m", status,
    })));
    // İki biten oturum: 12 katılımcıdan biri hep gelir, biri hiç gelmez, gerisi işaretsiz (gelmedi sayılır)
    const [s1, s2] = await db.insert(trainingSessions).values([
      { eventId: f.ev, title: "Unity 1", startsAt: new Date("2027-02-01T09:00:00Z"), endsAt: new Date("2027-02-01T11:00:00Z") },
      { eventId: f.ev, title: "Unity 2", startsAt: new Date("2027-02-02T09:00:00Z"), endsAt: new Date("2027-02-02T11:00:00Z") },
    ]).returning();
    const p0 = f.players[0]!.userId;
    await db.insert(attendance).values([s1!, s2!].map((s) => ({ sessionId: s.id, userId: p0, status: "present" as const, method: "manual" as const })));
    // Hakediş: bir eğitmen, 120 dk onaylı (ödendi) + 90 dk onay bekliyor
    instructor = await loadActor(db, (await makeUser(db, "rp-egitmen@balikesir.edu.tr", [{ role: "instructor", eventId: f.ev }])).id);
    const [w1, w2] = await db.insert(workLogs).values([
      { sessionId: s1!.id, userId: instructor.userId, role: "instructor" as const, plannedMinutes: 120, minutes: 120, status: "approved" as const },
      { sessionId: s2!.id, userId: instructor.userId, role: "instructor" as const, plannedMinutes: 90, minutes: 90, status: "pending" as const },
    ]).returning();
    await db.insert(payouts).values({ eventId: f.ev, userId: instructor.userId, workLogId: w1!.id, kind: "regular", minutes: 120, hourlyKurus: 75000, amountKurus: 150000, status: "paid", paidAt: AFTER });
    void w2;
    await saveJuryScore(db, f.jury[0]!, f.teams[0]!.gameId, { scores: sc(8), feedback: "GIZLI-YORUM", submit: true }, DURING);
  });

  it("yetki: yalnızca organizatör/admin; bilinmeyen etkinlik 404", async () => {
    await expect(eventReport(db, f.jury[0]!, f.ev, AFTER)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(eventReport(db, f.players[0]!, f.ev, AFTER)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(eventReport(db, instructor, f.ev, AFTER)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(eventReport(db, f.org, "bozuk", AFTER)).rejects.toBeInstanceOf(NotFoundError);
    await expect(crossYearReport(db, f.players[0]!, AFTER)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("başvuru, devam, teslim, jüri ve bütçe sayıları doğru", async () => {
    const r = await eventReport(db, f.org, f.ev, AFTER);
    expect(r.applications).toMatchObject({ total: 5, quota: 40, confirmed: 2 });
    expect(r.applications.byStatus).toMatchObject({ confirmed: 2, rejected: 1, waitlisted: 1, submitted: 1, accepted: 0 });
    expect(r.applications.byFaculty[0]).toEqual({ label: "Mühendislik Fakültesi", n: 3 });
    expect(r.attendance).toMatchObject({ sessions: 2, ended: 2, participants: 9, belowThreshold: 8 });
    expect(r.attendance.average).toBe(Math.round(100 / 9));
    expect(r.submissions).toEqual({ teams: 3, submitted: 2, published: 0 });
    expect(r.jury).toMatchObject({ jurors: 2, expected: 4, submitted: 1, revealed: false });
    expect(r.budget).toMatchObject({ paidKurus: 150000, approvedKurus: 0, totalKurus: 150000, approvedMinutes: 120, pendingMinutes: 90, instructors: 1 });
  });

  it("yıllar arası: yönetilen etkinlikler; organizatör yalnızca kendi etkinliğini görür", async () => {
    const mine = await crossYearReport(db, f.org, AFTER);
    expect(mine.map((r) => r.event.id)).toEqual([f.ev]);
    const admin = await loadActor(db, (await makeUser(db, "rp-admin@balikesir.edu.tr", [{ role: "admin", eventId: null }])).id);
    const all = await crossYearReport(db, admin, AFTER);
    expect(all.map((r) => r.event.year)).toEqual([2027, 2026, 2025]);
    expect(crossYearTables(all)[0]!.rows).toHaveLength(3);
  });

  it("dışa aktarma: CSV formül çalıştırmaz, kişisel veri yok", async () => {
    const tables = reportTables(await eventReport(db, f.org, f.ev, AFTER));
    const csv = toCsv(tables);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain('"Fakülte: =HYPERLINK(""x"")"');
    // Hiçbir hücre formül karakteriyle başlamaz
    expect(csv).not.toMatch(/(^|;)"?[=+@]/m);
    expect(csv).toContain("Toplam hakediş (TL);1500");
    for (const leak of ["gizli0@", "Gizli Aday", "202000000", "GIZLI-YORUM", "+90 555"]) expect(csv).not.toContain(leak);
  });

  it("dışa aktarma: geçerli xlsx paketi, sayılar sayı hücresi, formül yok", async () => {
    const tables = reportTables(await eventReport(db, f.org, f.ev, AFTER));
    const files = unzipSync(toXlsx(tables));
    expect(Object.keys(files)).toEqual(expect.arrayContaining(["[Content_Types].xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet6.xml"]));
    const wb = strFromU8(files["xl/workbook.xml"]!);
    expect(wb).toContain('name="Bütçe"');
    const s2 = strFromU8(files["xl/worksheets/sheet2.xml"]!);
    expect(s2).not.toContain("<f>");
    expect(s2).toContain("=HYPERLINK(&quot;x&quot;)"); // metin olarak, kaçışlı
    expect(strFromU8(files["xl/worksheets/sheet1.xml"]!)).toMatch(/<c r="B4"><v>5<\/v><\/c>/);
  });

  it("dışa aktarma: PDF geçerli, Türkçe başlık kodlanmış, çok sayfa", async () => {
    const tables = reportTables(await eventReport(db, f.org, f.ev, AFTER));
    const long = { title: "Uzun", header: ["Sıra", "Değer"], rows: Array.from({ length: 120 }, (_, i) => [`Satır ${i}`, i]) };
    const pdf = Buffer.from(toPdf("Yıllık rapor", "DINO JAM 2027", [...tables, long], AFTER));
    const s = pdf.toString("latin1");
    expect(s.startsWith("%PDF-1.4")).toBe(true);
    expect(s.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(s).not.toMatch(/\/(JavaScript|JS|Launch|URI)\b/);
    const count = Number(/\/Count (\d+)/.exec(s)![1]);
    expect(count).toBeGreaterThan(1);
    // İlk sayfa içeriğinde "Başvuru" başlığı ş harfi (0x85) ile kodlanmış
    const m = /stream\n([\s\S]*?)\nendstream/.exec(s)!;
    const first = inflateSync(Buffer.from(m[1]!, "latin1")).toString("latin1");
    expect(first).toContain("(Ba\\205vuru)");
  });

  it("dışa aktarma denetime yazılır", async () => {
    const { auditExport } = await import("@/server/services/reports");
    await auditExport(db, f.org, f.ev, "csv", reportTables(await eventReport(db, f.org, f.ev, AFTER)));
    const rows = await db.select().from(auditLogs);
    expect(rows.some((r) => r.action === "report.exported" && r.eventId === f.ev)).toBe(true);
  });
});
