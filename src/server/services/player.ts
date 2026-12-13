import { and, asc, eq, isNull } from "drizzle-orm";
import { stageState } from "@/lib/format";
import type { Actor } from "../auth/can";
import type { Db } from "../db/client";
import { certificates, eventStages, events } from "../db/schema";
import { ForbiddenError } from "../errors";
import { myAttendance } from "./attendance";
import { inputsProgress } from "./creative";
import { myGameSummary } from "./games";
import { getJamState } from "./jam";
import { myNotifications } from "./notifications";
import { mySkill, myTeam } from "./teams";
import { nextSession } from "./training";

/**
 * SCR-07 Oyuncu paneli (FR-06, 08, 09, 14): katılımcının ilerlemesi, sıradaki görevi ve başarımları.
 * Yeni veri yazmaz; mevcut servisleri birleştirir. Yalnızca etkinliğin katılımcısı okuyabilir.
 */
export type NextTask = { title: string; detail: string; href: string; cta: string };

export async function playerDashboard(db: Db, actor: Actor, eventId: string, now = new Date()) {
  if (!actor.roles.some((r) => r.role === "participant" && r.eventId === eventId)) throw new ForbiddenError();

  const [[ev], stages, att, inputs, skill, team, training, jam, notes, certs] = await Promise.all([
    db.select({ name: events.name }).from(events).where(eq(events.id, eventId)),
    db.select({ code: eventStages.code, title: eventStages.title, startsAt: eventStages.startsAt, endsAt: eventStages.endsAt })
      .from(eventStages).where(eq(eventStages.eventId, eventId)).orderBy(asc(eventStages.position)),
    myAttendance(db, actor, eventId, now),
    inputsProgress(db, actor, eventId, now),
    mySkill(db, actor, eventId),
    myTeam(db, actor, eventId),
    nextSession(db, actor, eventId, now),
    getJamState(db, actor, eventId, now).catch(() => null),
    myNotifications(db, actor, now, 30),
    db.select({ id: certificates.id }).from(certificates).where(and(eq(certificates.eventId, eventId), eq(certificates.userId, actor.userId), isNull(certificates.revokedAt))),
  ]);
  const game = team ? await myGameSummary(db, actor, eventId) : null;
  // Katılımcı rolü, kabul ve katılım onayı tamamlandıktan sonra verilir (FR-05): başvuru adımı tamamdır.
  const appStep = 4;

  const active = stages.find((s) => stageState(s.startsAt, s.endsAt, now) === "active") ?? null;
  const upcoming = stages.find((s) => s.startsAt > now) ?? null;
  const gameStep = !game ? 0 : game.status === "published" ? 3 : game.status === "submitted" ? 2 : game.versions > 0 ? 1 : 0;

  // ── Sıradaki görev: ilk tutan kural ──
  const next = training?.next ?? null;
  let task: NextTask;
  if (next && next.state === "now") task = { title: `Şimdi: ${next.title}`, detail: "Oturum sürüyor. Eğitmenin ekranındaki QR kodu okutarak yoklama ver.", href: `/egitim/${next.id}`, cta: "Oturuma git" };
  else if (inputs && inputs.open && inputs.filled < inputs.required) task = { title: "Yaratıcı girdilerini yaz", detail: `${inputs.filled}/${inputs.required} girdi sandıkta. Sandık kilitlenmeden tamamla.`, href: "/girdiler", cta: "Girdileri yaz" };
  else if (!skill) task = { title: "Jam rolünü seç", detail: "Takımlar kurulurken rolün (geliştirici, tasarımcı, sanatçı, ses) dikkate alınır.", href: "#jam-rolu", cta: "Rolünü seç" };
  else if (jam?.phase === "running" && team && gameStep < 2) task = { title: "Oyununu teslim et", detail: "Jam sürüyor. Bir sürüm yükle ve bitmeden kesinleştir.", href: "/takim/oyun", cta: "SAVE GAME" };
  else if (next) task = { title: `Sıradaki oturum: ${next.title}`, detail: "Takvimdeki yerini kontrol et; oturum başlayınca QR yoklaması açılır.", href: `/egitim/${next.id}`, cta: "Oturuma bak" };
  else if (certs.length > 0) task = { title: "Sertifikan hazır", detail: "PDF olarak indir ya da doğrulama bağlantısını paylaş.", href: "/sertifikalarim", cta: "Sertifikalarım" };
  else task = { title: "Duyuruları takip et", detail: "Şimdilik bekleyen görevin yok. Yeni bir şey olduğunda zil çalar.", href: "/bildirimler", cta: "Bildirimler" };

  const news = notes.filter((n) => n.eventId === eventId).slice(0, 3).map((n) => ({ id: n.id, title: n.title, publishedAt: n.publishedAt!, unread: !n.readAt }));
  const attended = att.sessions.some((x) => x.status === "present" || x.status === "late");

  return {
    event: {
      name: ev?.name ?? "", activeStage: active ? { code: active.code, title: active.title } : null,
      nextStage: upcoming ? { code: upcoming.code, title: upcoming.title, startsAt: upcoming.startsAt } : null,
    },
    progress: {
      application: { step: appStep, max: 4 },
      attendance: { rate: att.rate, threshold: att.threshold, warn: att.warn },
      inputs: inputs ? { filled: inputs.filled, required: inputs.required, open: inputs.open } : null,
      submission: { step: gameStep, max: 3, status: game?.status ?? null },
    },
    nextTask: task,
    team: team ? { name: team.name, size: team.size } : null,
    game, skill, jamPhase: jam?.phase ?? null,
    news,
    achievements: [
      { id: "kabul", title: "Kampa kabul", unlocked: appStep >= 4 },
      { id: "yoklama", title: "İlk yoklama", unlocked: attended },
      { id: "sandik", title: "Sandık doldu", unlocked: !!inputs && inputs.filled >= inputs.required },
      { id: "takim", title: "Takım kuruldu", unlocked: !!team },
      { id: "teslim", title: "Oyun teslim", unlocked: gameStep >= 2 },
      { id: "sertifika", title: "Sertifika", unlocked: certs.length > 0 },
    ],
  };
}

export type PlayerDashboard = Awaited<ReturnType<typeof playerDashboard>>;
