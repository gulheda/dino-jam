import type { Metadata } from "next";
import Link from "next/link";
import { PanelBar } from "@/components/auth/PanelBar";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, Alert, SubmitButton } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ATTENDANCE_LABEL } from "@/lib/attendance";
import { ROLE_LABEL, shortDate } from "@/lib/format";
import { can } from "@/server/auth/can";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { listSessions, myAttendance } from "@/server/services/attendance";
import { formatTl, myPayouts } from "@/server/services/payouts";
import { mySkill, myTeam } from "@/server/services/teams";
import { getJamState, openTicketCount } from "@/server/services/jam";
import { myGameSummary } from "@/server/services/games";
import { listJuryGames } from "@/server/services/jury";
import { nextSession } from "@/server/services/training";
import { inputsProgress } from "@/server/services/creative";
import { myCertificates } from "@/server/services/certificates";
import { playerDashboard } from "@/server/services/player";
import { myStaffTasks } from "@/server/services/operations";
import { setStaffTaskStatusAction } from "@/app/actions/operations";
import { STAFF_TASK_STATUS_BADGE, STAFF_TASK_STATUS_LABEL } from "@/lib/operations";
import { PlayerHome } from "@/components/player/PlayerHome";
import { hhmm, dayKey } from "@/lib/training";
import { GAME_STATUS_LABEL } from "@/lib/games";
import { Countdown } from "@/components/ui/Countdown";
import { SkillPicker } from "@/components/teams/SkillPicker";

export const metadata: Metadata = { title: "Panel" };
export const dynamic = "force-dynamic";

const ROLE_HINT: Record<string, string> = {
  applicant: "Başvurunun durumunu buradan takip edeceksin.",
  participant: "Bölüm haritan, görevlerin ve XP'n burada açılacak.",
  instructor: "Oturumların, yoklama ve ödev değerlendirme burada.",
  assistant_instructor: "Ustana yardımcı olduğun oturumlar burada.",
  jury: "Sana atanan oyunlar ve puanlama formu burada.",
  organizer: "Etkinlik kontrol odası: başvurular, takvim, duyurular.",
  admin: "Ana bilgisayar: kullanıcılar, roller ve sistem ayarları.",
};

export default async function PanelPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const s = await requireUser("/panel");
  const { m } = await searchParams;
  const active = s.roles.find((r) => r.role === s.session.activeRole && r.eventId === s.session.activeEventId);
  const db = await getDb();
  const now = new Date();
  const teaching = active?.eventId && (active.role === "instructor" || active.role === "assistant_instructor")
    ? (await listSessions(db, s.actor, active.eventId)).filter((x) => x.endsAt > new Date(now.getTime() - 12 * 3600_000) && (active.role === "assistant_instructor" || x.instructorId === s.user.id)).slice(0, 6)
    : null;
  const pay = teaching && active?.eventId ? await myPayouts(db, s.actor, active.eventId, now) : null;
  const mine = active?.eventId && active.role === "participant" ? await myAttendance(db, s.actor, active.eventId, now) : null;
  const skill = mine && active?.eventId ? await mySkill(db, s.actor, active.eventId) : null;
  const team = mine && active?.eventId ? await myTeam(db, s.actor, active.eventId) : null;
  const game = team && active?.eventId ? await myGameSummary(db, s.actor, active.eventId) : null;
  const training = active?.eventId && ["participant", "instructor", "assistant_instructor"].includes(active.role) ? await nextSession(db, s.actor, active.eventId, now) : null;
  const inputs = active?.role === "participant" && active.eventId ? await inputsProgress(db, s.actor, active.eventId, now) : null;
  const juryDesk = active?.role === "jury" && active.eventId ? await listJuryGames(db, s.actor, active.eventId).catch(() => null) : null;
  const jam = mine && active?.eventId ? await getJamState(db, s.actor, active.eventId, now).catch(() => null) : null;
  const support = active?.eventId && can(s.actor, "jam.support", { eventId: active.eventId }) && active.role !== "participant" ? await openTicketCount(db, s.actor, active.eventId) : null;
  const player = active?.role === "participant" && active.eventId ? await playerDashboard(db, s.actor, active.eventId, now) : null;
  const tasks = active && active.role !== "participant" ? await myStaffTasks(db, s.actor) : [];
  const certs = await myCertificates(db, s.actor);
  const validCerts = certs.filter((c) => !c.revokedAt).length;
  const time = (d: Date) => d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
  const certCard = certs.length > 0 && (
            <HudCard title="Sertifikalarım" badge={<span className={`badge ${validCerts ? "badge--neon" : "badge--muted"}`}>{validCerts} GEÇERLİ</span>}>
              <p>{certs[0]!.title}{certs.length > 1 ? ` ve ${certs.length - 1} belge daha` : ""}. PDF olarak indir ya da doğrulama bağlantısını paylaş.</p>
              <Link className="pixel-btn pixel-btn--primary" href="/sertifikalarim">Sertifikalarıma git</Link>
            </HudCard>
          );
  const trainingCard = training && training.total > 0 && (
            <HudCard active={training.next?.state === "now"} title="Eğitim kampı" badge={<span className="badge badge--cyan">{training.done}/{training.total}</span>}>
              {training.next ? (
                <p>{training.next.state === "now" ? "Şimdi: " : "Sıradaki: "}<strong>{training.next.title}</strong><br /><small>{dayKey(training.next.startsAt)} · {hhmm(training.next.startsAt)}{training.next.location && ` · ${training.next.location}`}</small></p>
              ) : <p>Tüm oturumlar tamamlandı.</p>}
              <Link className="pixel-btn pixel-btn--primary" href={training.next ? `/egitim/${training.next.id}` : "/egitim"}>{training.next ? "Oturuma git" : "Görev listesi"}</Link>
            </HudCard>
          );
  const jamCard = jam && jam.phase !== "unscheduled" && (
            <HudCard title="Jam" badge={jam.theme ? <span className="badge badge--neon">TEMA AÇIK</span> : <span className="badge badge--muted">TEMA GİZLİ</span>}>
              {jam.phase === "ended" ? <p>Jam bitti.</p>
                : !jam.theme && jam.themeRevealAt ? <Countdown target={jam.themeRevealAt.toISOString()} serverNow={now.toISOString()} label="TEMA AÇIKLANIYOR" />
                : jam.jamEndsAt ? <><p>Tema: <strong>{jam.theme}</strong></p><Countdown target={(jam.phase === "running" ? jam.jamEndsAt : jam.jamStartsAt ?? jam.jamEndsAt).toISOString()} serverNow={now.toISOString()} label={jam.phase === "running" ? "JAM BİTİŞİNE" : "JAM BAŞLANGICINA"} /></> : null}
              <Link className="pixel-btn pixel-btn--primary" href="/jam">Jam arenası</Link>
            </HudCard>
          );
  const attendanceCard = mine && (
            <HudCard title="Devamım" badge={mine.warn ? <span className="badge badge--brick">UYARI</span> : undefined}>
              <div className="my-attendance">
                {mine.rate === null ? <p>Henüz biten oturum yok. Oturumlarda eğitmenin ekranındaki QR kodu okutarak yoklama verirsin.</p> : (
                  <>
                    <ProgressBar value={mine.rate} max={100} label={`Devam oranı · eşik %${mine.threshold}`} />
                    {mine.warn && <Alert tone="error">Devam oranın %{mine.rate}; sertifika ve jam için gereken %{mine.threshold} eşiğinin altında. Kaçırdığın oturum için mazeretin varsa eğitmenine bildir.</Alert>}
                  </>
                )}
                {mine.sessions.length > 0 && (
                  <ul className="my-attendance__list">
                    {mine.sessions.map((x) => {
                      const lab = x.status ? ATTENDANCE_LABEL[x.status] : null;
                      return <li key={x.id}><span>{x.title} <span className="field__help">· {shortDate(x.startsAt)}</span></span>{lab ? <StatusBadge status={lab[0]} label={lab[1]} /> : <span className="field__help">yaklaşan</span>}</li>;
                    })}
                  </ul>
                )}
              </div>
            </HudCard>
          );
  return (
    <>
      <TopBar />
      <main id="icerik" className="panel">
        <PanelBar s={s} />
        <div className="container panel__body">
          {m === "sifre" && <Alert tone="ok">Şifren değiştirildi. Diğer cihazlardaki oturumların kapatıldı.</Alert>}
          <p className="eyebrow">Lobi</p>
          <h1 className="section-title">Hoş geldin, {s.user.fullName.split(" ")[0]}</h1>
          {active && !player ? (
            <HudCard active title={active.eventName ?? "Tüm sistem"} badge={<span className="badge badge--neon">{ROLE_LABEL[active.role]}</span>}>
              <p>{ROLE_HINT[active.role]}</p>
              <div className="admin-grid__actions">
                {(active.role === "organizer" || active.role === "admin") && <Link className="pixel-btn pixel-btn--primary" href={active.eventId ? `/yonetim/etkinlikler/${active.eventId}` : "/yonetim/etkinlikler"}>Kontrol odası → Etkinlik</Link>}
                {can(s.actor, "system.manage") && <Link className="pixel-btn pixel-btn--secondary" href="/yonetim/kullanicilar">Ana bilgisayar → Kullanıcılar</Link>}
              </div>
            </HudCard>
          ) : null}
          {player && active?.eventId && (
            <PlayerHome d={player} eventId={active.eventId} now={now}>
              <div className="player__row">
                <HudCard title="Karakter sınıfı"><div id="jam-rolu"><SkillPicker eventId={active.eventId} skill={skill} /></div></HudCard>
                {jamCard || trainingCard}
              </div>
              {jamCard && trainingCard}
              {attendanceCard}
              {certCard}
            </PlayerHome>
          )}
          {teaching && (
            <HudCard title="Oturumlarım">
              {teaching.length === 0 ? <p>Yaklaşan oturumun yok. Organizatör seni bir oturuma eğitmen olarak atadığında burada görünür.</p> : (
                <ul className="session-list">
                  {teaching.map((x) => (
                    <li key={x.id}>
                      <span><strong>{x.title}</strong><br /><span className="field__help">{shortDate(x.startsAt)} · {time(x.startsAt)}–{time(x.endsAt)}{x.location && ` · ${x.location}`}</span></span>
                      <Link className="pixel-btn pixel-btn--primary table__btn" href={`/yoklama/oturum/${x.id}`}>QR göster<span className="sr-only">: {x.title}</span></Link>
                    </li>
                  ))}
                </ul>
              )}
            </HudCard>
          )}
          {pay && (
            <HudCard title="Hakedişim">
              <dl className="kv">
                <div><dt>Bekleyen (tahmini)</dt><dd className="font-mono">{formatTl(pay.summary.pendingKurus)} TL</dd></div>
                <div><dt>Onaylı</dt><dd className="font-mono">{formatTl(pay.summary.approvedKurus)} TL</dd></div>
                <div><dt>Ödenen</dt><dd className="font-mono">{formatTl(pay.summary.paidKurus)} TL</dd></div>
              </dl>
              {pay.lines.length === 0 ? <p className="field__help">Oturumların bitince süren burada onay bekler.</p> : (
                <ul className="my-attendance__list">
                  {pay.lines.slice(-5).reverse().map((l) => (
                    <li key={l.workLogId}><span>{l.sessionTitle} <span className="field__help">· {l.minutes} dk · {l.status === "pending" ? "bekliyor" : l.status === "paid" ? "ödendi" : "onaylı"}</span></span><span className="font-mono">{formatTl(l.amountKurus + l.corrections.reduce((a, c) => a + c.amountKurus, 0))} TL</span></li>
                  ))}
                </ul>
              )}
            </HudCard>
          )}
          {mine && active?.eventId && !player && (
            <div className="payouts__grid">
              <HudCard title="Jam rolün">
                <SkillPicker eventId={active.eventId} skill={skill} />
              </HudCard>
              <HudCard title="Takımım" badge={team ? <span className="badge badge--neon">{team.size} KİŞİ</span> : undefined}>
                {team ? (
                  <>
                    <p><strong>{team.name}</strong></p>
                    <Link className="pixel-btn pixel-btn--primary" href="/takim">Takım üssüne git</Link>
                    {game && <p className="field__help">Oyun kaydı: <strong>{GAME_STATUS_LABEL[game.status]}</strong> · {game.versions} slot · <Link href="/takim/oyun">SAVE GAME</Link></p>}
                  </>
                ) : <p>Şu an bir takımda değilsin. Takımlar açıklandığında ya da organizatör seni bir takıma eklediğinde burada görünür.</p>}
              </HudCard>
            </div>
          )}
          {inputs && !player && (
            <HudCard active={inputs.open && inputs.filled < inputs.required} title="Yaratıcı girdiler" badge={<span className={`badge ${inputs.filled >= inputs.required ? "badge--neon" : "badge--cyan"}`}>{inputs.filled}/{inputs.required}</span>}>
              <ProgressBar value={inputs.filled} max={inputs.required} label={`${inputs.filled}/${inputs.required} girdi`} />
              <p>{inputs.open ? (inputs.deadline ? `Sandık ${shortDate(inputs.deadline)} tarihinde kilitlenir.` : "Kavram, renk ve cümleni sandığa koy.") : "Sandık kilitlendi."}</p>
              <Link className={`pixel-btn ${inputs.open && inputs.filled < inputs.required ? "pixel-btn--primary" : "pixel-btn--secondary"}`} href="/girdiler">{inputs.open ? "Girdileri yaz" : "Girdilerim"}</Link>
            </HudCard>
          )}
          {!player && certCard}
          {!player && trainingCard}
          {juryDesk && (
            <HudCard active={juryDesk.done < juryDesk.total} title="Jüri masası" badge={<span className={`badge ${juryDesk.done === juryDesk.total && juryDesk.total > 0 ? "badge--neon" : "badge--cyan"}`}>{juryDesk.done}/{juryDesk.total}</span>}>
              <ProgressBar value={juryDesk.done} max={Math.max(1, juryDesk.total)} label={`${juryDesk.done}/${juryDesk.total} oyun puanlandı`} />
              <Link className="pixel-btn pixel-btn--primary" href="/juri">{juryDesk.total === 0 ? "Jüri masası" : juryDesk.done < juryDesk.total ? "Puanlamaya devam et" : "Puanlarını gör"}</Link>
            </HudCard>
          )}
          {!player && jamCard}
          {tasks.length > 0 && (
            <HudCard title="Görevlerim" badge={<span className="badge badge--cyan">{tasks.filter((t) => t.status !== "done").length} AÇIK</span>}>
              <ul className="ops-tasks">
                {tasks.map((t) => (
                  <li key={t.id} className={`ops-tasks__item${t.status === "done" ? " is-done" : ""}`}>
                    <div className="ops-ws__head">
                      <strong>{t.title}</strong>
                      <span className={`badge ${STAFF_TASK_STATUS_BADGE[t.status]}`}>{STAFF_TASK_STATUS_LABEL[t.status]}</span>
                    </div>
                    <p className="field__help">{t.eventName}{t.dueAt && ` · son: ${shortDate(t.dueAt)} ${time(t.dueAt)}`}</p>
                    {t.note && <p className="ops-tasks__note">{t.note}</p>}
                    <div className="slot__actions">
                      {(["todo", "doing", "done"] as const).filter((x) => x !== t.status).map((x) => (
                        <ActionForm key={x} action={setStaffTaskStatusAction} hidden={{ taskId: t.id, status: x }} className="inline-form">
                          <SubmitButton variant="secondary" pendingText="…">{STAFF_TASK_STATUS_LABEL[x]}</SubmitButton>
                        </ActionForm>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </HudCard>
          )}
          {support !== null && (
            <HudCard title="Jam desteği" badge={support > 0 ? <span className="badge badge--brick">{support} AÇIK</span> : undefined}>
              <p>{support > 0 ? `${support} takım yardım bekliyor.` : "Açık destek talebi yok."}</p>
              <Link className="pixel-btn pixel-btn--secondary" href="/destek">Destek kutusu</Link>
            </HudCard>
          )}
          {!player && attendanceCard}
          {!active && (
            <div className="empty">
              <Dino pose="look" size={112} label="Etrafa bakan Dino" />
              <p>Henüz bir etkinlikte rolün yok. Başvurun kabul edildiğinde karakterin burada belirecek.</p>
              <Link className="pixel-btn pixel-btn--primary" href="/basvuru">Başvuru formu</Link>
            </div>
          )}
          <p className="panel__links"><Link href="/profil">Profilimi düzenle</Link> · <Link href="/sifre-degistir">Şifremi değiştir</Link></p>
        </div>
      </main>
    </>
  );
}
