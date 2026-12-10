import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { HudCard } from "@/components/ui/HudCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { STATE_LABEL, TRAINING_ROLES, dayKey, hhmm } from "@/lib/training";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { listSchedule } from "@/server/services/training";

export const metadata: Metadata = { title: "Eğitim takvimi" };
export const dynamic = "force-dynamic";

/** SCR-08: eğitim takvimi, "görev listesi" gibi. */
export default async function SchedulePage() {
  const s = await requireUser("/egitim");
  const role = s.roles.find((r) => r.eventId === s.session.activeEventId && (TRAINING_ROLES as readonly string[]).includes(r.role))
    ?? s.roles.find((r) => r.eventId && (TRAINING_ROLES as readonly string[]).includes(r.role));
  const now = new Date();
  const list = role?.eventId ? await orNotFound(listSchedule(await getDb(), s.actor, role.eventId, now)) : null;
  const days = list ? [...new Map(list.map((x) => [dayKey(x.startsAt), list.filter((y) => dayKey(y.startsAt) === dayKey(x.startsAt))])).entries()] : [];
  const nextId = list?.find((x) => x.state !== "done")?.id;
  const done = list?.filter((x) => x.state === "done").length ?? 0;
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner apply__inner--wide">
          <p className="eyebrow">SCR-08 · Eğitim kampı</p>
          <h1 className="auth__title">GÖREV LİSTESİ</h1>
          {!list ? (
            <div className="checkin">
              <Dino pose="look" size={168} label="Etrafa bakan Dino" />
              <p>Eğitim takvimi kampa kabul edilen katılımcılar ve eğitmenler içindir.</p>
              <Link className="pixel-btn pixel-btn--secondary" href="/panel">Panele dön</Link>
            </div>
          ) : list.length === 0 ? (
            <div className="checkin">
              <Dino pose="look" size={168} label="Etrafa bakan Dino" />
              <p>Takvim henüz açıklanmadı. Organizatör oturumları ekledikçe burada belirecek.</p>
            </div>
          ) : (
            <>
              <ProgressBar value={done} max={list.length} label={`${done}/${list.length} oturum tamamlandı`} />
              {days.map(([day, items]) => (
                <section key={day} className="quest-day" aria-labelledby={`d-${items[0]!.id}`}>
                  <h2 id={`d-${items[0]!.id}`} className="section-title">{day}</h2>
                  <ol className="quest-list">
                    {items.map((x) => (
                      <li key={x.id} className={`quest quest--${x.state}`}>
                        <HudCard active={x.id === nextId} title={x.title} badge={<span className={`badge ${STATE_LABEL[x.state][1]}`}>{STATE_LABEL[x.state][0]}</span>}>
                          <p className="quest__meta">{hhmm(x.startsAt)}–{hhmm(x.endsAt)}{x.location && ` · ${x.location}`}</p>
                          <p className="quest__meta">{x.instructors.length ? x.instructors.map((i) => i.fullName).join(", ") : "Eğitmen atanmadı"}{x.isMine && <span className="badge badge--cyan quest__mine">SENİN OTURUMUN</span>}</p>
                          <p className="quest__stats">
                            <span title="Materyal">▣ {x.materials} materyal</span> · <span title="Soru">? {x.questions} soru</span>
                            {x.myRating !== null && <> · <span aria-label={`Puanın ${x.myRating} / 5`}>{"♥".repeat(x.myRating)}{"♡".repeat(5 - x.myRating)}</span></>}
                          </p>
                          <Link className={`pixel-btn ${x.id === nextId ? "pixel-btn--primary" : "pixel-btn--secondary"}`} href={`/egitim/${x.id}`}>Oturuma git</Link>
                        </HudCard>
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            </>
          )}
        </div>
      </main>
    </>
  );
}
