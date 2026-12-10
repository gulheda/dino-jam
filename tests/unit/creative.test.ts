import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { auditLogs, creativeDraws, events, teamMembers, teams } from "@/server/db/schema";
import { ConflictError, ForbiddenError, ValidationError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import { drawInputs, hideInput, inputPool, myInputs, saveMyInputs, setInputsDeadline, teamChest } from "@/server/services/creative";
import { updateEventSettings } from "@/server/services/event-settings";
import { drawChests } from "@/lib/creative-draw";
import { freshDb, makeUser } from "../helpers";

const T0 = new Date("2027-02-10T09:00:00Z");
const CLOSE = new Date("2027-02-12T09:00:00Z");
const REVEAL = new Date("2027-02-14T09:00:00Z");
const after = new Date("2027-02-13T09:00:00Z");
const revealed = new Date("2027-02-14T10:00:00Z");

/** Sabit tohumlu rastgele; testler tekrarlanabilir. */
function seeded(seed = 7) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

describe("dağıtım algoritması", () => {
  const inputs = (author: string, n: number) => Array.from({ length: n }, (_, i) => ({ id: `${author}-${i}`, authorId: author, kind: (["concept", "color", "sentence"] as const)[i % 3]! }));
  it("takım kendi girdisini almaz, aynı girdi iki kez düşmez, havuz yetince her girdi tek takıma gider", () => {
    const pool = [...inputs("a", 3), ...inputs("b", 3), ...inputs("c", 3), ...inputs("d", 3)];
    const out = drawChests(pool, [{ id: "T1", memberIds: ["a", "b"] }, { id: "T2", memberIds: ["c", "d"] }], 3, seeded());
    for (const [team, ids] of out) {
      expect(ids).toHaveLength(3);
      expect(new Set(ids).size).toBe(3);
      const own = team === "T1" ? ["a", "b"] : ["c", "d"];
      expect(ids.every((id) => !own.includes(id.split("-")[0]!))).toBe(true);
    }
    const all = [...out.values()].flat();
    expect(new Set(all).size).toBe(all.length);
    // Tür sırası: kavram, renk, cümle
    expect(out.get("T1")!.map((id) => pool.find((p) => p.id === id)!.kind)).toEqual(["concept", "color", "sentence"]);
  });
  it("havuz yetmezse girdi tekrar kullanılır; uygun girdi yoksa sandık eksik kalır", () => {
    const out = drawChests(inputs("a", 2), [{ id: "T1", memberIds: ["x"] }, { id: "T2", memberIds: ["y"] }, { id: "T3", memberIds: ["a"] }], 2, seeded());
    expect(out.get("T1")).toHaveLength(2);
    expect(out.get("T2")).toHaveLength(2);
    expect(out.get("T3")).toHaveLength(0);
  });
});

describe("yaratıcı girdiler (FR-09.1)", () => {
  let db: Db; let ev: string; let org: Actor; let p: Actor[]; let outsider: Actor; let egt: Actor; let t1: string; let t2: string;

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    await db.update(events).set({ themeRevealAt: REVEAL, inputsCloseAt: null, inputsDrawnAt: null }).where(eq(events.id, ev));
    const u = async (e: string, role?: "organizer" | "participant" | "instructor") => loadActor(db, (await makeUser(db, e, role ? [{ role, eventId: ev }] : [])).id);
    org = await u("c-org@balikesir.edu.tr", "organizer");
    egt = await u("c-egt@balikesir.edu.tr", "instructor");
    outsider = await u("c-dis@ogr.balikesir.edu.tr");
    p = [];
    for (let i = 0; i < 4; i++) p.push(await u(`c-p${i}@ogr.balikesir.edu.tr`, "participant"));
    await updateEventSettings(db, org, ev, "creativeInputs", { concepts: 2, colors: 2, sentences: 1, perTeam: 3 });
    [t1, t2] = (await db.insert(teams).values([{ eventId: ev, name: "Kırmızı", position: 1 }, { eventId: ev, name: "Mavi", position: 2 }]).returning({ id: teams.id })).map((t) => t.id) as [string, string];
    await db.insert(teamMembers).values([
      { teamId: t1, userId: p[0]!.userId, eventId: ev }, { teamId: t1, userId: p[1]!.userId, eventId: ev },
      { teamId: t2, userId: p[2]!.userId, eventId: ev }, { teamId: t2, userId: p[3]!.userId, eventId: ev },
    ]);
  });

  it("yalnızca katılımcı yazar; doğrulama alan bazlı; aynı kavram iki kez olmaz", async () => {
    await expect(saveMyInputs(db, egt, ev, { concept_0: "Zaman" }, T0)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(saveMyInputs(db, outsider, ev, { concept_0: "Zaman" }, T0)).rejects.toBeInstanceOf(ForbiddenError);
    const bad = await saveMyInputs(db, p[0]!, ev, { concept_0: "Z", color_0: "kırmızı", sentence_0: "kısa", concept_1: "Yankı" }, T0).catch((e) => e);
    expect(bad).toBeInstanceOf(ValidationError);
    expect(Object.keys((bad as ValidationError).fields).sort()).toEqual(["color_0", "concept_0", "sentence_0"]);
    const dup = await saveMyInputs(db, p[0]!, ev, { concept_0: "Yankı", concept_1: "yankı" }, T0).catch((e) => e);
    expect((dup as ValidationError).fields).toHaveProperty("concept_1");
    await expect(saveMyInputs(db, p[0]!, ev, { concept_0: "Ya\nnkı" }, T0)).rejects.toBeInstanceOf(ValidationError);
  });

  it("kısmi kayıt, güncelleme ve silme; renk büyük harfe çevrilir; tamamlanma sayılır", async () => {
    await saveMyInputs(db, p[0]!, ev, { concept_0: "Yankı", color_0: "#ff004d" }, T0);
    let m = await myInputs(db, p[0]!, ev, T0);
    expect(m.values).toEqual({ concept_0: "Yankı", color_0: "#FF004D" });
    expect([m.filled, m.required, m.open]).toEqual([2, 5, true]);
    expect(m.deadline?.toISOString()).toBe(REVEAL.toISOString());
    await saveMyInputs(db, p[0]!, ev, { concept_0: "Yankı", concept_1: "Fosil", color_0: "", color_1: "#29ADFF", sentence_0: "Mağarada sesin geri döner." }, T0);
    m = await myInputs(db, p[0]!, ev, T0);
    expect(m.values).toEqual({ concept_0: "Yankı", concept_1: "Fosil", color_1: "#29ADFF", sentence_0: "Mağarada sesin geri döner." });
    expect(m.filled).toBe(4);
  });

  it("gizlilik: katılımcı yalnızca kendi girdisini görür; havuzu yalnızca organizatör görür", async () => {
    await saveMyInputs(db, p[2]!, ev, { concept_0: "Gizli kavram" }, T0);
    const m = await myInputs(db, p[1]!, ev, T0);
    expect(m.values).toEqual({});
    expect(JSON.stringify(m)).not.toContain("Gizli kavram");
    await expect(inputPool(db, p[0]!, ev, T0)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(inputPool(db, egt, ev, T0)).rejects.toBeInstanceOf(ForbiddenError);
    const pool = await inputPool(db, org, ev, T0);
    expect(pool.inputs.map((i) => i.value)).toContain("Gizli kavram");
    expect(pool.participants).toHaveLength(4);
  });

  it("son tarih: tema açıklamasından sonra olamaz; süre dolunca kayıt 409; dağıtım süreden önce 409", async () => {
    await expect(setInputsDeadline(db, p[0]!, ev, { closesAt: CLOSE.toISOString() })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setInputsDeadline(db, org, ev, { closesAt: "2027-03-01T00:00:00Z" })).rejects.toBeInstanceOf(ValidationError);
    await setInputsDeadline(db, org, ev, { closesAt: CLOSE.toISOString() });
    // Kalan katılımcılar girdilerini tamamlar.
    await saveMyInputs(db, p[1]!, ev, { concept_0: "Dino", concept_1: "Kuyruk", color_0: "#008751", color_1: "#FFEC27", sentence_0: "Kuyruğun her şeye çarpıyor." }, T0);
    await saveMyInputs(db, p[2]!, ev, { concept_0: "Gizli kavram", concept_1: "Ayna", color_0: "#7E2553", color_1: "#FFA300", sentence_0: "Her adımın bir gölgesi var." }, T0);
    await saveMyInputs(db, p[3]!, ev, { concept_0: "Rüzgâr", concept_1: "Saat", color_0: "#1D2B53", color_1: "#FFCCAA", sentence_0: "Işık söndüğünde dünya değişir." }, T0);
    await expect(drawInputs(db, org, ev, T0, seeded())).rejects.toBeInstanceOf(ConflictError);
    await expect(saveMyInputs(db, p[0]!, ev, { concept_0: "Geç" }, after)).rejects.toBeInstanceOf(ConflictError);
    expect((await myInputs(db, p[0]!, ev, after)).open).toBe(false);
  });

  it("moderasyon: gerekçeyle gizlenen girdi dağıtılmaz; denetime içerik yazılmaz", async () => {
    const pool = await inputPool(db, org, ev, after);
    const target = pool.inputs.find((i) => i.value === "Gizli kavram")!;
    await expect(hideInput(db, org, target.id, { reason: "" }, after)).rejects.toBeInstanceOf(ValidationError);
    await expect(hideInput(db, p[0]!, target.id, { reason: "Uygunsuz içerik" }, after)).rejects.toBeInstanceOf(ForbiddenError);
    await hideInput(db, org, target.id, { reason: "Uygunsuz içerik" }, after);
    const [log] = await db.select().from(auditLogs).where(eq(auditLogs.action, "creative.input_hidden"));
    expect(JSON.stringify(log?.data)).not.toContain("Gizli kavram");
    expect((await myInputs(db, p[2]!, ev, after)).hidden).toEqual(["concept_0"]);
  });

  it("dağıtım: her takıma 3 girdi, kendi üyelerinden değil, gizlenen yok; tema açıklanmadan üye göremez", async () => {
    await expect(drawInputs(db, p[0]!, ev, after)).rejects.toBeInstanceOf(ForbiddenError);
    const r = await drawInputs(db, org, ev, after, seeded());
    expect(r).toMatchObject({ teams: 2, inputs: 6, short: 0 });
    const chest1 = await teamChest(db, p[0]!, t1, after);
    expect(chest1).toMatchObject({ open: false, drawn: true, items: [] });
    await expect(teamChest(db, p[2]!, t1, revealed)).rejects.toBeInstanceOf(ForbiddenError);
    const org1 = await teamChest(db, org, t1, after);
    expect(org1.items).toHaveLength(3);
    const pool = await inputPool(db, org, ev, after);
    const authorOf = new Map(pool.inputs.map((i) => [`${i.kind}:${i.value}`, i.userId]));
    for (const [team, mem] of [[t1, [p[0]!, p[1]!]], [t2, [p[2]!, p[3]!]]] as const) {
      const c = await teamChest(db, mem[0], team, revealed);
      expect(c.open).toBe(true);
      expect(c.items.map((i) => i.kind)).toEqual(["concept", "color", "sentence"]);
      expect(c.items.every((i) => !mem.some((m) => m.userId === authorOf.get(`${i.kind}:${i.value}`)))).toBe(true);
      expect(c.items.some((i) => i.value === "Gizli kavram")).toBe(false);
      expect(JSON.stringify(c)).not.toMatch(/userId|fullName|author/);
    }
    // Süre geçti ve dağıtıldı: kayıt ve son tarih değişmez.
    await expect(setInputsDeadline(db, org, ev, { closesAt: "" })).rejects.toBeInstanceOf(ConflictError);
  });

  it("yeniden dağıtım açıklamadan önce serbest, sonra kilitli; açılan sandıkta gizleme 409", async () => {
    await drawInputs(db, org, ev, after, seeded(99));
    expect((await db.select().from(creativeDraws).where(eq(creativeDraws.eventId, ev)))).toHaveLength(6);
    await expect(drawInputs(db, org, ev, revealed, seeded())).rejects.toBeInstanceOf(ConflictError);
    const any = (await inputPool(db, org, ev, revealed)).inputs.find((i) => !i.hiddenAt)!;
    await expect(hideInput(db, org, any.id, { reason: "Geç kalan gizleme" }, revealed)).rejects.toBeInstanceOf(ConflictError);
  });
});
