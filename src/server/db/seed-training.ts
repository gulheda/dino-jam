import { and, eq, inArray } from "drizzle-orm";
import { randomToken, tokenHash } from "../auth/tokens";
import { loadActor } from "../services/auth";
import { approveWork, markPaid } from "../services/payouts";
import type { Db } from "./client";
import {
  announcements, applications, attendance, attendanceChanges, eventRoleAssignments, eventSettings, eventStages, events, participantSkills,
  payRates, sessionFeedback, sessionInstructors, sessionMaterials, sessionQuestions, trainingSessions, users, workLogs,
} from "./schema";

/**
 * Ödev 27 "eğitim veya yarışma aşamasında" örnek etkinlik: DINO JAM 2026 eğitim kampı aşamasında.
 * Tarihler sabittir (kurulum gününe göre kaymaz): eğitim 1 Aralık 2026 – 14 Şubat 2027, GameJam 20–22 Şubat 2027.
 * Katılımcılar uydurmadır (öğrenci no 99991…), parolaları yoktur. Var olan kurulumda da bir kez çalışır.
 */
const at = (s: string) => new Date(`${s}:00+03:00`);
const PLACE = "Balıkesir Teknokent Ön Kuluçka Merkezi";

export const TRAINING_STAGES: [string, string, string, string][] = [
  ["1-1", "Başvuru", "2026-10-01T09:00", "2026-11-15T23:59"],
  ["1-2", "Seçim ve kabul", "2026-11-16T09:00", "2026-11-30T18:00"],
  ["2-1", "Eğitim kampı", "2026-12-01T09:00", "2027-02-14T18:00"],
  ["2-2", "Yaratıcı girdiler ve takımlar", "2027-02-15T09:00", "2027-02-19T18:00"],
  ["3-1", "GameJam", "2027-02-20T10:00", "2027-02-22T23:59"],
  ["3-2", "Jüri sunumu ve ödül töreni", "2027-02-25T10:00", "2027-02-25T17:00"],
  ["4", "Sonuçlar ve arşiv", "2027-02-25T17:00", "2027-03-15T23:59"],
];

/** Haftalık cumartesi oturumları; ilk üçü yapıldı (yoklama, hakediş, soru, değerlendirme var). */
const SESSIONS: { title: string; day: string; online?: boolean; assistant?: boolean; description: string; links: [string, string][] }[] = [
  { title: "Unity'ye giriş: kurulum, sahne ve Git", day: "2026-12-05", assistant: true, description: "Unity Hub ve Visual Studio kurulumu, sahne ve prefab mantığı, Git ile sürüm kontrolü.", links: [["Unity kılavuzu", "https://docs.unity3d.com/Manual/index.html"], ["Git başlangıç", "https://git-scm.com/book/tr/v2"]] },
  { title: "2D platform oyunu: fizik ve kontrol", day: "2026-12-12", assistant: true, description: "Rigidbody2D, çarpışmalar, karakter kontrolü ve kamera takibi.", links: [["2D fizik", "https://docs.unity3d.com/Manual/Physics2DReference.html"]] },
  { title: "Piksel sanat ve animasyon", day: "2026-12-19", description: "Aseprite ile karakter çizimi, sprite sheet ve Unity animasyon sistemi.", links: [["Aseprite belgeleri", "https://www.aseprite.org/docs/"]] },
  { title: "Oyun tasarımı: çekirdek döngü ve seviye", day: "2027-01-09", description: "Çekirdek oyun döngüsü, zorluk eğrisi, seviye tasarımı.", links: [] },
  { title: "Ses ve müzik", day: "2027-01-16", online: true, description: "Ses efektleri, müzik döngüleri, Unity Audio Mixer.", links: [] },
  { title: "Arayüz (UI) ve menüler", day: "2027-01-23", assistant: true, description: "Canvas, menü akışı, skor ve can göstergeleri.", links: [] },
  { title: "Yapay zekâ ile oyun geliştirme", day: "2027-02-06", description: "Kod ve görsel üretiminde yapay zekâ araçları, sınırları ve lisans.", links: [] },
  { title: "WebGL/HTML5 derleme ve yayınlama", day: "2027-02-13", description: "WebGL derlemesi, itch.io'da yayınlama, jüriye sunulacak sürüm.", links: [] },
];
const DONE = 3;

/** Uydurma katılımcılar: [ad, kategori, sınıf]. */
const PEOPLE: [string, "programmer" | "designer", number][] = [
  ["Arda Koç", "programmer", 2], ["Defne Aydın", "designer", 3], ["Emre Yılmaz", "programmer", 3], ["İrem Polat", "programmer", 2],
  ["Kaan Erdem", "programmer", 3], ["Nehir Doğan", "designer", 2], ["Onur Kılıç", "programmer", 2], ["Pelin Acar", "programmer", 3],
  ["Rüzgar Tekin", "designer", 3], ["Sude Karaca", "programmer", 2], ["Tolga Uçar", "programmer", 3], ["Yağmur Er", "designer", 2],
];
/** Yapılan oturumlarda kişi başı yoklama (P: geldi, L: geç, E: mazeretli, A: mazeretsiz). Son kişi demo katılımcı. */
const MARKS = ["PPP", "PLP", "PPP", "PPE", "LPP", "PPP", "PAP", "PPP", "PPA", "PPP", "EPP", "PAA", "PPL"];
const STATUS = { P: "present", L: "late", E: "excused", A: "absent" } as const;

const slug = (name: string) => name.toLocaleLowerCase("tr").replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u").replace(/\s+/g, ".");

export async function seedTrainingDemo(db: Db) {
  const [ev] = await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2026"));
  if (!ev) return false;
  const [done] = await db.select({ id: trainingSessions.id }).from(trainingSessions).where(eq(trainingSessions.eventId, ev.id)).limit(1);
  if (done) return false;
  const staff = await db.select({ id: users.id, email: users.email }).from(users)
    .where(inArray(users.email, ["organizator@demo.dinojam.test", "egitmen@demo.dinojam.test", "katilimci@demo.dinojam.test"]));
  const by = (e: string) => staff.find((s) => s.email === e)?.id;
  const org = by("organizator@demo.dinojam.test"), teacher = by("egitmen@demo.dinojam.test"), demoUser = by("katilimci@demo.dinojam.test");
  if (!org || !teacher) return false;

  await db.transaction(async (tx) => {
    await tx.update(events).set({
      status: "published", tagline: "Eğitim kampı sürüyor: her cumartesi Teknokent'te.", quota: 24, programmerQuota: 16, designerQuota: 8,
      location: `${PLACE}, Çağış Yerleşkesi, Altıeylül/Balıkesir`, contactEmail: "dinojam@demo.dinojam.test",
      applicationOpensAt: at("2026-10-01T09:00"), applicationClosesAt: at("2026-11-15T23:59"),
      jamStartsAt: at("2027-02-20T10:00"), themeRevealAt: at("2027-02-20T10:00"), jamEndsAt: at("2027-02-22T23:59"),
    }).where(eq(events.id, ev.id));
    await tx.delete(eventStages).where(eq(eventStages.eventId, ev.id));
    await tx.insert(eventStages).values(TRAINING_STAGES.map(([code, title, from, to], i) => ({ eventId: ev.id, position: i + 1, code, title, startsAt: at(from), endsAt: at(to) })));
    const settings = { teams: { minSize: 3, maxSize: 3, minDesigners: 1 }, attendance: { thresholdPercent: 70, qrTtlSeconds: 30 } };
    await tx.insert(eventSettings).values({ eventId: ev.id, settings }).onConflictDoUpdate({ target: eventSettings.eventId, set: { settings } });

    // Ekip: demo organizatör ve eğitmen bu etkinlikte de görevli; bir yardımcı eğitmen (giriş yapamaz)
    await tx.insert(users).values({ email: "yardimci@egitmen.dinojam.test", fullName: "Yusuf Yardımcı", title: "Yardımcı eğitmen", bio: "Unity oturumlarında uygulama desteği veriyor.", publicProfile: true }).onConflictDoNothing();
    const [assistant] = await tx.select({ id: users.id }).from(users).where(eq(users.email, "yardimci@egitmen.dinojam.test"));
    await tx.insert(eventRoleAssignments).values([
      { userId: org, eventId: ev.id, role: "organizer" as const }, { userId: teacher, eventId: ev.id, role: "instructor" as const },
      { userId: assistant!.id, eventId: ev.id, role: "assistant_instructor" as const },
    ]).onConflictDoNothing();

    // Katılımcılar: onaylı başvuru + katılımcı rolü + jam rolü
    const people: { id: string; name: string }[] = [];
    for (const [i, [name, category, classYear]] of PEOPLE.entries()) {
      const email = `${slug(name)}@ogr.balikesir.edu.tr`;
      await tx.insert(users).values({ email, fullName: name }).onConflictDoNothing();
      const [u] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
      people.push({ id: u!.id, name });
      await tx.insert(applications).values({
        eventId: ev.id, userId: u!.id, studentNo: `99991${String(i + 1).padStart(4, "0")}`, fullName: name, email, phone: `+90 555 100 00${String(i + 1).padStart(2, "0")}`,
        faculty: category === "designer" ? "Güzel Sanatlar Fakültesi" : "Mühendislik Fakültesi", department: category === "designer" ? "Grafik Tasarımı" : "Bilgisayar Mühendisliği",
        classYear, category, gpaCenti: 260 + ((i * 37) % 110), status: "confirmed", trackingTokenHash: tokenHash(randomToken()),
        createdAt: at("2026-10-20T12:00"), kvkkConsentAt: at("2026-10-20T12:00"), emailVerifiedAt: at("2026-10-20T12:05"),
        studentVerifiedAt: at("2026-11-18T10:00"), studentVerifiedBy: org, decidedAt: at("2026-11-25T10:00"), respondedAt: at("2026-11-26T10:00"),
      });
      await tx.insert(eventRoleAssignments).values({ userId: u!.id, eventId: ev.id, role: "participant" }).onConflictDoNothing();
      await tx.insert(participantSkills).values({ eventId: ev.id, userId: u!.id, skill: category === "designer" ? "designer" : "developer" }).onConflictDoNothing();
    }
    if (demoUser) {
      people.push({ id: demoUser, name: "Kaan Katılımcı" });
      await tx.insert(eventRoleAssignments).values({ userId: demoUser, eventId: ev.id, role: "participant" }).onConflictDoNothing();
      await tx.insert(participantSkills).values({ eventId: ev.id, userId: demoUser, skill: "developer" }).onConflictDoNothing();
    }

    // Ücret tarifeleri: eğitmen ve yardımcı eğitmen bağımsız (kuruş/saat)
    await tx.insert(payRates).values([
      { eventId: ev.id, userId: teacher, hourlyKurus: 150000, createdBy: org },
      { eventId: ev.id, userId: assistant!.id, hourlyKurus: 75000, createdBy: org },
    ]).onConflictDoNothing();

    for (const [si, s] of SESSIONS.entries()) {
      const startsAt = at(`${s.day}T10:00`), endsAt = at(`${s.day}T${s.online ? "13:00" : "16:00"}`);
      const [row] = await tx.insert(trainingSessions).values({
        eventId: ev.id, title: s.title, description: s.description, startsAt, endsAt, location: s.online ? "Çevrim içi" : PLACE, instructorId: teacher,
      }).returning({ id: trainingSessions.id });
      const sid = row!.id;
      await tx.insert(sessionInstructors).values([{ sessionId: sid, userId: teacher }, ...(s.assistant ? [{ sessionId: sid, userId: assistant!.id }] : [])]);
      if (s.links.length) await tx.insert(sessionMaterials).values(s.links.map(([title, url]) => ({ sessionId: sid, kind: "link" as const, title, url, uploadedBy: teacher })));
      if (si >= DONE) continue;

      // Yapılan oturum: yoklama, değişiklik geçmişi, hakediş, soru-cevap, değerlendirme
      for (const [pi, p] of people.entries()) {
        const mark = STATUS[(MARKS[pi] ?? "PPP")[si] as keyof typeof STATUS];
        const [a] = await tx.insert(attendance).values({
          sessionId: sid, userId: p.id, status: mark, method: mark === "present" || mark === "late" ? (pi % 3 ? "qr" : "manual") : "manual",
          recordedBy: teacher, recordedAt: new Date(startsAt.getTime() + (mark === "late" ? 40 : 5) * 60_000), note: mark === "excused" ? "Sağlık raporu" : null,
        }).returning({ id: attendance.id });
        if (mark === "excused") await tx.insert(attendanceChanges).values({ attendanceId: a!.id, changedBy: org, fromStatus: "absent", toStatus: "excused", note: "Rapor teslim edildi", changedAt: new Date(endsAt.getTime() + 86400_000) });
        if (mark === "present" && pi % 2 === 0) await tx.insert(sessionFeedback).values({ sessionId: sid, userId: p.id, rating: 4 + (pi % 4 === 0 ? 1 : 0), comment: pi % 4 === 0 ? "Uygulamalı anlatım çok iyiydi." : "" });
      }
      const minutes = (endsAt.getTime() - startsAt.getTime()) / 60_000;
      // Gerçekleşen süre: 2. oturum 30 dk erken bitti. Onay ve ödeme aşağıda servisle (hakediş + denetim kaydı)
      await tx.insert(workLogs).values([
        { sessionId: sid, userId: teacher, role: "instructor" as const, plannedMinutes: minutes, minutes: si === 1 ? minutes - 30 : minutes },
        ...(s.assistant ? [{ sessionId: sid, userId: assistant!.id, role: "assistant_instructor" as const, plannedMinutes: minutes, minutes }] : []),
      ]);
      await tx.insert(sessionQuestions).values({
        sessionId: sid, userId: people[si]!.id, body: ["Git'te yanlışlıkla commit ettiğim dosyayı nasıl geri alırım?", "Karakter duvara yapışıyor, ne yapmalıyım?", "Sprite sheet'i Unity'de nasıl bölerim?"][si]!,
        answer: ["`git restore --staged <dosya>` ile sahneden çıkar; gönderdiysen `git revert` kullan.", "Collider'a sürtünmesi sıfır bir Physics Material 2D ver.", "Sprite Mode: Multiple seç, Sprite Editor'da Slice ile grid'e göre böl."][si]!,
        answeredBy: teacher, answeredAt: new Date(endsAt.getTime() + 3600_000), createdAt: new Date(endsAt.getTime() - 1800_000),
      });
    }
    await tx.insert(sessionQuestions).values({ sessionId: (await tx.select({ id: trainingSessions.id }).from(trainingSessions).where(and(eq(trainingSessions.eventId, ev.id), eq(trainingSessions.title, SESSIONS[DONE]!.title))))[0]!.id, userId: people[4]!.id, body: "Bu hafta seviye tasarımı için hazırlık yapmamız gereken bir şey var mı?" });

    await tx.insert(announcements).values([
      { eventId: ev.id, title: "Eğitim kampı başladı", body: "Her cumartesi 10.00'da Teknokent'teyiz. Yoklama QR kodla alınır; devam koşulu %70.", publishedAt: at("2026-12-01T09:00"), createdBy: org },
      { eventId: ev.id, title: "Program değişikliği: Ses ve müzik çevrim içi", body: "16 Ocak oturumu çevrim içi yapılacak, bağlantı materyallerde paylaşılacak.", publishedAt: at("2026-12-20T12:00"), createdBy: org, isPublic: false },
    ]);
  });

  // Hakediş: ilk oturum onaylandı ve ödendi, ikincisi onaylandı (ödeme bekliyor), üçüncüsü onay bekliyor
  const actor = await loadActor(db, org);
  const logs = await db.select({ id: workLogs.id, title: trainingSessions.title }).from(workLogs)
    .innerJoin(trainingSessions, eq(trainingSessions.id, workLogs.sessionId)).where(eq(trainingSessions.eventId, ev.id));
  for (const l of logs) {
    const si = SESSIONS.findIndex((s) => s.title === l.title);
    if (si >= DONE - 1) continue;
    const p = await approveWork(db, actor, l.id, at(`${SESSIONS[si]!.day}T18:00`));
    if (si === 0) await markPaid(db, actor, p.id, at("2026-12-15T12:00"));
  }
  return true;
}
