import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { auditLogs, events } from "@/server/db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import {
  addDevlog, answerTicket, closeTicket, createTask, deleteTask, extendJam, getJamState, jamMonitor,
  listTickets, openTicket, setJamTheme, setTaskStatus, teamBoard,
} from "@/server/services/jam";
import { commitTeams, myTeam, resetTeams, setSkill } from "@/server/services/teams";
import { freshDb, makeUser } from "../helpers";

describe("jam süreci (FR-11.2, FR-11.3)", () => {
  let db: Db; let ev: string; let org: Actor; let teacher: Actor; let jury: Actor; const ps: Actor[] = [];
  let teamA: string; let teamB: string;
  const start = new Date("2027-03-20T10:00:00Z");
  const end = new Date("2027-03-22T10:00:00Z");
  const mid = new Date("2027-03-21T10:00:00Z");

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    await db.update(events).set({ themeRevealAt: start, jamStartsAt: start, jamEndsAt: end }).where(eq(events.id, ev));
    org = await loadActor(db, (await makeUser(db, "j-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    teacher = await loadActor(db, (await makeUser(db, "j-egt@balikesir.edu.tr", [{ role: "instructor", eventId: ev }])).id);
    jury = await loadActor(db, (await makeUser(db, "j-juri@balikesir.edu.tr", [{ role: "jury", eventId: ev }])).id);
    for (let i = 0; i < 6; i++) {
      const a = await loadActor(db, (await makeUser(db, `j-p${i}@ogr.balikesir.edu.tr`, [{ role: "participant", eventId: ev }])).id);
      await setSkill(db, a, ev, a.userId, i < 2 ? "designer" : "developer");
      ps.push(a);
    }
    await commitTeams(db, org, ev, 3);
    teamA = (await myTeam(db, ps[0]!, ev))!.id;
    teamB = (await myTeam(db, ps[1]!, ev))!.id;
  });

  it("tema: yalnızca organizatör yazar; uzunluk denetlenir", async () => {
    await expect(setJamTheme(db, ps[0]!, ev, "Tema", mid)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setJamTheme(db, org, ev, "x", new Date("2027-03-01"))).rejects.toBeInstanceOf(ValidationError);
    await setJamTheme(db, org, ev, "Yankı", new Date("2027-03-01"));
    const [a] = await db.select().from(auditLogs).where(eq(auditLogs.action, "jam.theme_set"));
    expect(a!.data).toEqual({ length: 5 });
  });

  it("evreler: bekliyor → açıklandı → sürüyor → bitti", async () => {
    await db.update(events).set({ themeRevealAt: new Date("2027-03-19T10:00:00Z") }).where(eq(events.id, ev));
    expect((await getJamState(db, null, ev, new Date("2027-03-18"))).phase).toBe("waiting");
    expect((await getJamState(db, null, ev, new Date("2027-03-19T12:00:00Z"))).phase).toBe("revealed");
    expect((await getJamState(db, null, ev, mid)).phase).toBe("running");
    expect((await getJamState(db, null, ev, end)).phase).toBe("ended");
    await expect(getJamState(db, null, "00000000-0000-0000-0000-000000000000", mid)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("uzatma: gerekçe ve sınır; bitiş ileri alınır, geçmiş ve denetim yazılır; bitmiş jam uzatılamaz", async () => {
    await expect(extendJam(db, teacher, ev, { minutes: 30, reason: "Sunucu sorunu" }, mid)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(extendJam(db, org, ev, { minutes: 30, reason: "" }, mid)).rejects.toBeInstanceOf(ValidationError);
    await expect(extendJam(db, org, ev, { minutes: 1, reason: "Çok kısa uzatma" }, mid)).rejects.toBeInstanceOf(ValidationError);
    await extendJam(db, org, ev, { minutes: "30", reason: "Elektrik kesintisi yaşandı" }, mid);
    const s = await getJamState(db, null, ev, mid);
    expect(s.jamEndsAt!.toISOString()).toBe("2027-03-22T10:30:00.000Z");
    expect(s.extensions).toEqual([expect.objectContaining({ minutes: 30, reason: "Elektrik kesintisi yaşandı" })]);
    expect((await db.select().from(auditLogs).where(eq(auditLogs.action, "jam.extended")))).toHaveLength(1);
    await expect(extendJam(db, org, ev, { minutes: 30, reason: "Geç kalan uzatma" }, new Date("2027-03-23"))).rejects.toBeInstanceOf(ConflictError);
  });

  it("görevler: üyeler ekler ve taşır; başka takım ve jüri giremez; atanan kişi takımdan olmalı", async () => {
    const [a0, a1] = [ps[0]!, ps[1]!];
    const t = await createTask(db, a0, teamA, { title: "Ana karakter hareketi", assigneeId: a0.userId }, mid);
    await expect(createTask(db, a1, teamA, { title: "Sızma denemesi" }, mid)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(createTask(db, jury, teamA, { title: "Jüri görevi" }, mid)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(createTask(db, a0, teamA, { title: "Yanlış atama", assigneeId: a1.userId }, mid)).rejects.toBeInstanceOf(ValidationError);
    await expect(createTask(db, a0, teamA, { title: "" }, mid)).rejects.toBeInstanceOf(ValidationError);
    await setTaskStatus(db, a0, t.id, "doing", mid);
    await expect(setTaskStatus(db, a1, t.id, "done", mid)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setTaskStatus(db, a0, t.id, "uçtu", mid)).rejects.toBeInstanceOf(ValidationError);
    const t2 = await createTask(db, a0, teamA, { title: "Silinecek görev" }, mid);
    await deleteTask(db, a0, t2.id, mid);
    const board = await teamBoard(db, a0, teamA);
    expect(board.tasks.map((x) => [x.title, x.status])).toEqual([["Ana karakter hareketi", "doing"]]);
    await expect(teamBoard(db, a1, teamA)).rejects.toBeInstanceOf(ForbiddenError);
    expect((await teamBoard(db, org, teamA)).tasks).toHaveLength(1);
  });

  it("devlog: uzunluk, yalnızca üye; jam bitince pano salt okunur", async () => {
    await expect(addDevlog(db, ps[0]!, teamA, "kısa", mid)).rejects.toBeInstanceOf(ValidationError);
    await addDevlog(db, ps[0]!, teamA, "İlk gün: hareket ve zıplama hazır.", mid);
    await expect(addDevlog(db, ps[1]!, teamA, "Başka takımdan yazı denemesi", mid)).rejects.toBeInstanceOf(ForbiddenError);
    const after = new Date("2027-03-23");
    await expect(addDevlog(db, ps[0]!, teamA, "Jam bittikten sonra yazı", after)).rejects.toBeInstanceOf(ConflictError);
    await expect(createTask(db, ps[0]!, teamA, { title: "Geç görev" }, after)).rejects.toBeInstanceOf(ConflictError);
    expect((await teamBoard(db, ps[0]!, teamA)).devlogs[0]).toMatchObject({ body: "İlk gün: hareket ve zıplama hazır." });
  });

  it("destek: üye açar; eğitmen görür ve yanıtlar; katılımcı yanıtlayamaz; kapatılan yanıtlanamaz", async () => {
    const t = await openTicket(db, ps[1]!, teamB, { subject: "Unity derleme hatası", body: "WebGL derlemesi bellek hatası veriyor." }, mid);
    await expect(openTicket(db, ps[1]!, teamA, { subject: "Başka takım", body: "Başka takım adına talep denemesi" }, mid)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listTickets(db, ps[1]!, ev)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(answerTicket(db, ps[1]!, t.id, "Kendi yanıtım")).rejects.toBeInstanceOf(ForbiddenError);
    expect((await listTickets(db, teacher, ev)).map((x) => [x.subject, x.status, x.teamName])).toEqual([["Unity derleme hatası", "open", expect.any(String)]]);
    await answerTicket(db, teacher, t.id, "Player Settings'te bellek boyutunu 512 MB yap.");
    const b = await teamBoard(db, ps[1]!, teamB);
    expect(b.tickets[0]).toMatchObject({ status: "answered", reply: "Player Settings'te bellek boyutunu 512 MB yap." });
    await expect(closeTicket(db, ps[0]!, t.id)).rejects.toBeInstanceOf(ForbiddenError);
    await closeTicket(db, ps[1]!, t.id);
    await expect(answerTicket(db, teacher, t.id, "Geç yanıt")).rejects.toBeInstanceOf(ConflictError);
  });

  it("izleme: takım başına ilerleme; yalnızca organizatör; jam başladıktan sonra takımlar sıfırlanamaz", async () => {
    const m = await jamMonitor(db, org, ev);
    const a = m.find((x) => x.teamId === teamA)!;
    expect(a).toMatchObject({ tasksDone: 0, tasksTotal: 1, devlogs: 1, openTickets: 0 });
    await expect(jamMonitor(db, teacher, ev)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(resetTeams(db, org, ev, "Jam sırasında sıfırlama denemesi", mid)).rejects.toBeInstanceOf(ConflictError);
  });
});
