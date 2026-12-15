import { inflateSync } from "node:zlib";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { attendance, auditLogs, certificates, events, teamMembers, trainingSessions } from "@/server/db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { validatePdf } from "@/server/files/pdf";
import { buildCertificatePdf, textWidth } from "@/server/files/certificate-pdf";
import { loadActor } from "@/server/services/auth";
import {
  autoIssueCertificates, certificatePdf, issueCertificate, issueEligible, listCertificatesAdmin, myCertificates, newCode, revokeCertificate, verifyCertificate,
} from "@/server/services/certificates";
import { updateEventSettings } from "@/server/services/event-settings";
import { addAward, saveJuryScore } from "@/server/services/jury";
import { normalizeCode } from "@/lib/certificates";
import { freshDb, makeUser } from "../helpers";
import { AFTER, DURING, juryFixture } from "../jury-fixture";

const ORIGIN = "https://dinojam.test";
const sc = (a: number, b: number, c: number, d: number) => ({ "Eğlence": a, "Tema uyumu": b, "Görsel ve ses": c, "Teknik": d });

describe("belge numarası", () => {
  it("üretilen numara biçime uyar ve normalize edilir", () => {
    const c = newCode(2027);
    expect(c).toMatch(/^DJ27-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(normalizeCode(c.toLowerCase().replace(/-/g, " "))).toBe(c);
  });
  it("O/I/L karışıklığı düzeltilir; bozuk numara reddedilir", () => {
    expect(normalizeCode("dj27-7kq4-m9xo")).toBe("DJ27-7KQ4-M9X0");
    expect(normalizeCode("DJ27-IL00-0000")).toBe("DJ27-1100-0000");
    expect(normalizeCode("DJ27-7KQ4-M9XU")).toBeNull(); // U alfabede yok
    expect(normalizeCode("DJ27-7KQ4")).toBeNull();
    expect(normalizeCode("'; DROP TABLE certificates;--")).toBeNull();
  });
});

describe("sertifika PDF'i", () => {
  const input = {
    kind: "award" as const, code: "DJ27-7KQ4-M9XA", holderName: "Şule Işık Ğİ", eventName: "DINO JAM 2027", title: "Başarı Sertifikası", detail: "Birincilik · Piksel Koşu",
    signerName: "DINO JAM Organizasyon Kurulu", signerTitle: "Balıkesir Üniversitesi", issuedAt: new Date("2027-03-23T10:00:00Z"), verifyUrl: `${ORIGIN}/sertifika/DJ27-7KQ4-M9XA`,
  };
  it("geçerli, etkin içeriksiz tek sayfalık PDF; Türkçe harfler kodlanır", () => {
    const bytes = buildCertificatePdf(input);
    expect(() => validatePdf("sertifika.pdf", bytes)).not.toThrow();
    const text = Buffer.from(bytes).toString("latin1");
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("/Differences [128 /Gbreve /gbreve /Idotaccent /dotlessi /Scedilla /scedilla]");
    expect(text).toContain("/Count 1");
    const start = text.indexOf("stream\n") + 7;
    const content = inflateSync(Buffer.from(bytes.subarray(start, text.indexOf("\nendstream")))).toString("latin1");
    expect(content).toContain("(\\204ule I\\205\\203k \\200\\202) Tj"); // Ş=0x84, ş=0x85, ı=0x83, Ğ=0x80, İ=0x82
    expect(content).toContain("Belge no: DJ27-7KQ4-M9XA");
    expect(content.split(" re f").length).toBeGreaterThan(200); // QR ve Dino dikdörtgenleri
  });
  it("genişlik tablosu: kalın yazı daha geniş, boş metin sıfır", () => {
    expect(textWidth("", 12)).toBe(0);
    expect(textWidth("DINO JAM", 12, true)).toBeGreaterThan(textWidth("DINO JAM", 12));
  });
});

describe("sertifika servisleri (FR-16.1, FR-16.2)", () => {
  let db: Db; let f: Awaited<ReturnType<typeof juryFixture>>; let teamA: string[]; let teamB: string[];
  let egitmen: Actor; let bosEgitmen: Actor; let disOrg: Actor;

  beforeAll(async () => {
    db = await freshDb();
    f = await juryFixture(db, "crt", { teamCount: 2, juryCount: 2, finalize: 1 });
    const members = async (teamId: string) => (await db.select({ u: teamMembers.userId }).from(teamMembers).where(eq(teamMembers.teamId, teamId))).map((r) => r.u).sort();
    teamA = await members(f.teams[0]!.id); teamB = await members(f.teams[1]!.id);
    egitmen = await loadActor(db, (await makeUser(db, "crt-egt@balikesir.edu.tr", [{ role: "instructor", eventId: f.ev }])).id);
    bosEgitmen = await loadActor(db, (await makeUser(db, "crt-egt2@balikesir.edu.tr", [{ role: "assistant_instructor", eventId: f.ev }])).id);
    const other = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2026")))[0]!.id;
    disOrg = await loadActor(db, (await makeUser(db, "crt-org2@balikesir.edu.tr", [{ role: "organizer", eventId: other }])).id);

    // İki bitmiş oturum; A takımının son üyesi hiç gelmedi (devam %0).
    const ss = await db.insert(trainingSessions).values([1, 2].map((d) => ({
      eventId: f.ev, title: `Oturum ${d}`, startsAt: new Date(`2027-03-0${d}T09:00:00Z`), endsAt: new Date(`2027-03-0${d}T11:00:00Z`), instructorId: egitmen.userId,
    }))).returning({ id: trainingSessions.id });
    const present = [...teamA.slice(0, 2), ...teamB];
    await db.insert(attendance).values(ss.flatMap((s) => present.map((userId) => ({ sessionId: s.id, userId, status: "present" as const, method: "manual" as const }))));
    await saveJuryScore(db, f.jury[0]!, f.teams[0]!.gameId, { scores: sc(9, 9, 9, 9), feedback: "", submit: true }, DURING);
    await addAward(db, f.org, f.ev, { name: "Birincilik", kind: "rank", rank: "1" }, DURING);
  });

  it("yetki: katılımcı ve başka etkinliğin organizatörü yönetemez", async () => {
    await expect(listCertificatesAdmin(db, f.players[0]!, f.ev, AFTER)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(issueEligible(db, disOrg, f.ev, AFTER)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(issueCertificate(db, f.jury[0]!, f.ev, { userId: teamA[0], kind: "participation" }, AFTER)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("koşul: devam eşiği, oyun teslimi, eğitmen ve jüri; sonuçlar açıklanmadan ödül yok", async () => {
    const before = await listCertificatesAdmin(db, f.org, f.ev, AFTER);
    const by = (k: string) => before.pending.filter((p) => p.kind === k).map((p) => p.userId).sort();
    expect(by("participation")).toEqual(teamA.slice(0, 2).sort()); // B teslim etmedi, A3 gelmedi
    expect(by("instructor")).toEqual([egitmen.userId]); // oturumu olmayan yardımcı usta yok
    expect(by("jury")).toEqual([f.jury[0]!.userId]); // puan göndermeyen jüri yok
    expect(by("award")).toEqual([]);
    expect(before.people.some((p) => p.userId === bosEgitmen.userId)).toBe(true);

    expect((await issueEligible(db, f.org, f.ev, AFTER)).issued).toBe(4);
    expect((await issueEligible(db, f.org, f.ev, AFTER)).issued).toBe(0); // ikinci kez çift yazmaz
  });

  it("sonuçlar açıklanınca kazanan takımın her üyesine ödül belgesi", async () => {
    await db.update(events).set({ resultsRevealAt: new Date("2027-03-22T12:00:00Z") }).where(eq(events.id, f.ev));
    expect((await issueEligible(db, f.org, f.ev, AFTER)).issued).toBe(3);
    const rows = await db.select().from(certificates).where(eq(certificates.kind, "award"));
    expect(rows.map((r) => r.userId).sort()).toEqual(teamA);
    expect(rows[0]!.detail).toMatch(/^Birincilik · /);
    expect(rows[0]!.title).toBe("Başarı Sertifikası");
  });

  it("eş zamanlı iki toplu tanımlama aynı belgeyi iki kez yazmaz", async () => {
    await updateEventSettings(db, f.org, f.ev, "certificates", { minAttendancePercent: 0, requireSubmission: false, signerName: "Prof. Deneme Dekan", signerTitle: "Mühendislik Fakültesi" });
    const [a, b] = await Promise.all([issueEligible(db, f.org, f.ev, AFTER), issueEligible(db, f.org, f.ev, AFTER)]);
    expect(a.issued + b.issued).toBe(4); // A3 + B takımının 3 üyesi
    const part = await db.select({ u: certificates.userId }).from(certificates).where(eq(certificates.kind, "participation"));
    expect(new Set(part.map((p) => p.u)).size).toBe(part.length);
    expect(part.length).toBe(6);
  });

  it("belge metni dondurulur: imzacı değişse de eski belge aynı kalır", async () => {
    const [first] = await db.select().from(certificates).where(eq(certificates.userId, egitmen.userId));
    expect(first!.signerName).toBe("DINO JAM Organizasyon Kurulu");
    expect(first!.detail).toBe("Eğitmen");
    const newer = await db.select().from(certificates).where(eq(certificates.userId, teamB[0]!));
    expect(newer[0]!.signerName).toBe("Prof. Deneme Dekan");
  });

  it("iptal: gerekçe zorunlu, iki kez iptal 409, yetkisiz 403, yok 404; denetime gerekçe yazılmaz", async () => {
    const [c] = await db.select().from(certificates).where(eq(certificates.userId, f.jury[0]!.userId));
    await expect(revokeCertificate(db, f.org, c!.id, { reason: "x" }, AFTER)).rejects.toBeInstanceOf(ValidationError);
    await expect(revokeCertificate(db, disOrg, c!.id, { reason: "Yanlış kişiye düzenlendi" }, AFTER)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(revokeCertificate(db, f.org, "00000000-0000-0000-0000-000000000000", { reason: "Yanlış kişiye" }, AFTER)).rejects.toBeInstanceOf(NotFoundError);
    const both = await Promise.allSettled([1, 2].map(() => revokeCertificate(db, f.org, c!.id, { reason: "Yanlış kişiye düzenlendi" }, AFTER)));
    expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((both.find((r) => r.status === "rejected") as PromiseRejectedResult).reason).toBeInstanceOf(ConflictError);
    const log = await db.select().from(auditLogs).where(eq(auditLogs.entityId, c!.id));
    expect(log.map((l) => l.action)).toEqual(["certificate.revoked"]);
    expect(JSON.stringify(log[0]!.data)).not.toContain("Yanlış");
  });

  it("iptal edilen belge toplu tanımlamada geri gelmez; elle yeniden düzenlenir, yeni numara alır", async () => {
    expect((await issueEligible(db, f.org, f.ev, AFTER)).issued).toBe(0);
    const old = (await db.select().from(certificates).where(eq(certificates.userId, f.jury[0]!.userId)))[0]!;
    const re = await issueCertificate(db, f.org, f.ev, { userId: f.jury[0]!.userId, kind: "jury" }, AFTER);
    expect(re.code).not.toBe(old.code);
    await expect(issueCertificate(db, f.org, f.ev, { userId: f.jury[0]!.userId, kind: "jury" }, AFTER)).rejects.toBeInstanceOf(ConflictError);
    await expect(issueCertificate(db, f.org, f.ev, { userId: teamA[0], kind: "jury" }, AFTER)).rejects.toBeInstanceOf(ValidationError);
    await expect(issueCertificate(db, f.org, f.ev, { userId: "x", kind: "award" }, AFTER)).rejects.toBeInstanceOf(ValidationError);
    expect((await verifyCertificate(db, old.code)).status).toBe("revoked");
    expect((await verifyCertificate(db, re.code)).status).toBe("valid");
  });

  it("oyuncu yalnızca kendi belgelerini görür; iptal bilgisiyle", async () => {
    const mine = await myCertificates(db, f.jury[0]!);
    expect(mine).toHaveLength(2);
    expect(mine.filter((m) => m.revokedAt)).toHaveLength(1);
    const p = f.players.find((x) => x.userId === teamA[0])!;
    expect((await myCertificates(db, p)).map((m) => m.kind).sort()).toEqual(["award", "participation"]);
  });

  it("doğrulama yalnızca belgede yazanı döner; PDF yalnızca geçerli belgede", async () => {
    const [c] = await db.select().from(certificates).where(eq(certificates.userId, egitmen.userId));
    const v = await verifyCertificate(db, c!.code.toLowerCase());
    expect(v.status).toBe("valid");
    expect(Object.keys(v.status === "valid" ? v.certificate : {}).sort()).toEqual(["body", "code", "detail", "eventName", "holderName", "issuedAt", "kind", "revokedAt", "signerName", "signerTitle", "title"]);
    expect((await verifyCertificate(db, "DJ27-0000-0000")).status).toBe("not_found");
    expect((await verifyCertificate(db, "çöp")).status).toBe("not_found");
    const pdf = await certificatePdf(db, c!.code, ORIGIN);
    expect(Buffer.from(pdf.bytes).toString("latin1")).toContain("%%EOF");
    await expect(certificatePdf(db, "DJ27-0000-0000", ORIGIN)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("zamanlayıcı: sonuçları açıklanan etkinlikte bir kez çalışır", async () => {
    await db.delete(certificates);
    await updateEventSettings(db, f.org, f.ev, "certificates", { minAttendancePercent: 70, requireSubmission: true });
    const n = await autoIssueCertificates(db, AFTER);
    expect(n).toBe(2 + 1 + 1 + 3); // katılım + eğitmen + jüri + ödül
    expect(await autoIssueCertificates(db, AFTER)).toBe(0);
    const [e] = await db.select({ at: events.certificatesIssuedAt }).from(events).where(eq(events.id, f.ev));
    expect(e!.at).toEqual(AFTER);
    const auto = await db.select({ by: certificates.issuedBy }).from(certificates);
    expect(auto.every((r) => r.by === null)).toBe(true);
  });
});
