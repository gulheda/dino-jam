import { describe, expect, it } from "vitest";
import { can } from "@/server/auth/can";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, seedArchiveDemo, seedDemoUsers } from "@/server/db/seed-demo";
import { getArchivedEvent } from "@/server/services/archive";
import { getSession, login } from "@/server/services/auth";
import { seedBudgetDemo } from "@/server/db/seed-budget";
import { seedMediaDemo } from "@/server/db/seed-media";
import { seedApplicationsDemo } from "@/server/db/seed-applications";
import { budgetTotals, publicSponsors } from "@/server/services/budget";
import { prepareMedia } from "@/server/files/media";
import { mediaWall, moderationQueue, wallEvent } from "@/server/services/media";
import { memoryStore } from "@/server/storage";
import { freshDb } from "../helpers";

describe("demo hesaplar", () => {
  it("her rol için giriş yapılabilir, ikinci çağrı bir şey eklemez", async () => {
    const db = await freshDb();
    expect(await seedDemoUsers(db)).toBe(true);
    expect(await seedDemoUsers(db)).toBe(false);
    const { token } = await login(db, { email: DEMO_ACCOUNTS[0].email, password: DEMO_PASSWORD });
    const s = await getSession(db, token);
    expect(s && can(s.actor, "system.manage")).toBe(true);
    const jury = await login(db, { email: "juri@demo.dinojam.test", password: DEMO_PASSWORD });
    expect((await getSession(db, jury.token))?.roles).toHaveLength(2);
  });

  it("arşiv demosu: 2025 Hall of Fame dolu, ikinci çağrı bir şey eklemez, sentetik jüri giriş yapamaz", async () => {
    const db = await freshDb();
    expect(await seedArchiveDemo(db)).toBe(true);
    expect(await seedArchiveDemo(db)).toBe(false);
    const a = await getArchivedEvent(db, "dino-jam-2025");
    expect(a.stats).toMatchObject({ teams: 6, games: 6, publishedGames: 6 });
    expect(a.results!.podium.map((p) => p.place)).toEqual([1, 2, 3]);
    expect(a.results!.awards).toHaveLength(5);
    await expect(login(db, { email: "arsiv-juri1@demo.dinojam.test", password: DEMO_PASSWORD })).rejects.toThrow();
  });

  it("medya demosu: 2027 duvarında 3 onaylı + 1 bekleyen, arşivde 2 kare; PNG'ler geçerli; ikinci çağrı bir şey eklemez", async () => {
    const db = await freshDb();
    await seedDemoUsers(db);
    const store = memoryStore();
    expect(await seedMediaDemo(db, store)).toBe(true);
    expect(await seedMediaDemo(db, store)).toBe(false);
    const ev = await wallEvent(db, null);
    const wall = await mediaWall(db, null, ev.id);
    expect(wall.items).toHaveLength(3);
    expect([...wall.albums].sort()).toEqual(["Atölye", "Açılış", "Jam gecesi"].sort());
    const org = (await getSession(db, (await login(db, { email: "organizator@demo.dinojam.test", password: DEMO_PASSWORD })).token))!.actor;
    expect((await moderationQueue(db, org, ev.id)).pending).toHaveLength(1);
    expect((await getArchivedEvent(db, "dino-jam-2025")).media).toHaveLength(2);
    const png = await store.get((await db.query.mediaItems.findFirst())!.storageKey);
    expect("error" in prepareMedia(png!)).toBe(false);
  });

  it("bütçe demosu: 2027'de 3 sponsor, gelir > gider; sponsorlu kalemler gidere yazılmaz; 2025'te kayıt var", async () => {
    const db = await freshDb();
    await seedDemoUsers(db);
    expect(await seedBudgetDemo(db)).toBe(true);
    expect(await seedBudgetDemo(db)).toBe(false);
    const ev = await wallEvent(db, null);
    expect((await publicSponsors(db, ev.id)).map((s) => s.tier)).toEqual(["main", "gold", "supporter"]);
    const t = await budgetTotals(db, ev.id);
    expect(t.incomeKurus).toBe(5_000_000);
    expect(t.costLines.find((l) => l.key === "catering")!.kurus).toBe(45 * 9000 + 45 * 14000 * 2);
    expect(t.balanceKurus).toBeGreaterThan(0);
    expect(t.inKind.length).toBeGreaterThanOrEqual(4);
  });

  it("aday demosu: 8 sentetik başvuru; doğrulanmış ve puanlanmışlar asil listede, doğrulanmamışlar dışarıda; ikinci çağrı bir şey eklemez", async () => {
    const { buildShortlist } = await import("@/server/services/review");
    const { loadActor } = await import("@/server/services/auth");
    const { users } = await import("@/server/db/schema");
    const { eq } = await import("drizzle-orm");
    const { events } = await import("@/server/db/schema");
    const db = await freshDb();
    await seedDemoUsers(db);
    const store = memoryStore();
    expect(await seedApplicationsDemo(db, store)).toBe(true);
    expect(await seedApplicationsDemo(db, store)).toBe(false);
    const [{ id: evId }] = await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027")) as [{ id: string }];
    const [org] = await db.select({ id: users.id }).from(users).where(eq(users.email, "organizator@demo.dinojam.test"));
    const list = await buildShortlist(db, await loadActor(db, org!.id), evId);
    expect(list.primary.length + list.waitlist.length).toBe(5);
    expect(list.unverified).toBe(1);
    expect(list.unreviewed).toBe(2);
    // Demo transkriptleri metin içerir: otomatik kontrol okur, Kerem'in beyanı transkriptten yüksek.
    const { checkTranscript } = await import("@/server/services/transcript");
    const { applications } = await import("@/server/db/schema");
    const orgActor = await loadActor(db, org!.id);
    const apps = await db.select({ id: applications.id, name: applications.fullName, gpa: applications.gpaCenti }).from(applications).where(eq(applications.eventId, evId));
    for (const a of apps) {
      const tc = await checkTranscript(db, store, orgActor, a.id);
      expect(tc).toMatchObject({ hasText: true, isBaun: true, studentNoFound: true });
      expect(tc!.gpaCenti).toBe(a.name === "Kerem Öztürk" ? a.gpa! - 20 : a.gpa);
    }
    // Canlıdaki eski metinsiz demo transkripti: tekrar yazmayı reddeden veritabanı deposunda bir kez yenilenir.
    const { dbStore } = await import("@/server/storage");
    const { files } = await import("@/server/db/schema");
    const strict = dbStore(async () => db);
    const [ece] = await db.select({ fileId: applications.transcriptFileId }).from(applications).where(eq(applications.fullName, "Ece Yıldırım"));
    await strict.put("transcripts/eskidemotranskriptanahtari", new TextEncoder().encode("%PDF-1.7\n% SENTETIK TRANSKRIPT - eski\n%%EOF\n"));
    await db.update(files).set({ storageKey: "transcripts/eskidemotranskriptanahtari" }).where(eq(files.id, ece!.fileId!));
    expect(await seedApplicationsDemo(db, strict)).toBe(true);
    expect(await seedApplicationsDemo(db, strict)).toBe(false);
    expect(await strict.get("transcripts/eskidemotranskriptanahtari")).toBeNull();
    const eceApp = apps.find((a) => a.name === "Ece Yıldırım")!;
    expect(await checkTranscript(db, strict, orgActor, eceApp.id)).toMatchObject({ hasText: true, gpaCenti: eceApp.gpa });
  });

  it("profil demosu: etkinlik konumu, ekip unvanları, 2025 arşivinde program ve eğitmen; ikinci çağrı bir şey eklemez", async () => {
    const { seedProfilesDemo } = await import("@/server/db/seed-profiles");
    const { getLandingData } = await import("@/server/services/events");
    const db = await freshDb();
    await seedDemoUsers(db);
    expect(await seedProfilesDemo(db)).toBe(true);
    expect(await seedProfilesDemo(db)).toBe(false);
    const landing = await getLandingData(db);
    expect(landing.event?.location).toContain("Balıkesir");
    expect(landing.staff.map((s) => s.title)).toContain("Kamp koordinatörü");
    const arc = await getArchivedEvent(db, "dino-jam-2025");
    expect(arc.program).toHaveLength(4);
    expect(arc.staff.map((s) => s.roles)).toContainEqual(["Eğitmen"]);
  });

  it("oyun künyesi demosu: 2025'in ilk üç oyununda tür, kapak, 2 ekran görüntüsü, görevli ekip; ikinci çağrı bir şey eklemez", async () => {
    const { seedGameDetailsDemo } = await import("@/server/db/seed-games");
    const { getGamePage } = await import("@/server/services/games");
    const { listPublishedGames } = await import("@/server/services/jury");
    const db = await freshDb();
    await seedDemoUsers(db);
    await seedArchiveDemo(db);
    const store = memoryStore();
    expect(await seedGameDetailsDemo(db, store)).toBe(true);
    expect(await seedGameDetailsDemo(db, store)).toBe(false);
    const withCover = (await listPublishedGames(db)).filter((g) => g.coverId);
    expect(withCover).toHaveLength(3);
    const page = await getGamePage(db, null, withCover[0]!.gameId);
    expect(page.genre).toBeTruthy();
    expect(page.screenshots).toHaveLength(2);
    expect(page.credits.length).toBeGreaterThan(1);
    expect(page.credits.every((c) => c.role && c.name.endsWith("."))).toBe(true);
  });
});
