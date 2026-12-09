import type { Metadata } from "next";
import Link from "next/link";
import { answerTicketAction, closeTicketAction } from "@/app/actions/jam";
import { TopBar } from "@/components/TopBar";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { TICKET_STATUS } from "@/lib/jam";
import { can } from "@/server/auth/can";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { listTickets } from "@/server/services/jam";

export const metadata: Metadata = { title: "Destek talepleri" };
export const dynamic = "force-dynamic";

const when = (d: Date) => d.toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

/** Jam destek kutusu: eğitmen, yardımcı eğitmen ve organizatör. */
export default async function SupportPage({ searchParams }: { searchParams: Promise<{ etkinlik?: string }> }) {
  const { etkinlik } = await searchParams;
  const s = await requireUser(etkinlik ? `/destek?etkinlik=${encodeURIComponent(etkinlik)}` : "/destek");
  const eligible = s.roles.filter((r) => r.eventId && can(s.actor, "jam.support", { eventId: r.eventId }));
  const eventId = etkinlik && can(s.actor, "jam.support", { eventId: etkinlik }) ? etkinlik
    : (eligible.find((r) => r.eventId === s.session.activeEventId) ?? eligible[0])?.eventId ?? null;
  const tickets = eventId ? await listTickets(await getDb(), s.actor, eventId) : null;
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner apply__inner--wide">
          <p className="eyebrow">Usta · Jam desteği</p>
          <h1 className="auth__title">DESTEK TALEPLERİ</h1>
          {!tickets ? (
            <div className="checkin">
              <Dino pose="look" size={112} label="Etrafa bakan Dino" />
              <p>Destek kutusu eğitmenler ve organizatörler içindir.</p>
              <Link className="pixel-btn pixel-btn--secondary" href="/panel">Panele dön</Link>
            </div>
          ) : tickets.length === 0 ? (
            <div className="checkin">
              <Dino pose="idle" size={112} label="Dinlenen Dino" />
              <p>Açık destek talebi yok. Takımlar talep açınca burada görünür.</p>
            </div>
          ) : (
            <ul className="ticket-inbox">
              {tickets.map((t) => {
                const [cls, lab] = TICKET_STATUS[t.status];
                return (
                  <li key={t.id}>
                    <HudCard title={t.subject} badge={<span className={`badge ${cls}`}>{lab}</span>} active={t.status === "open"}>
                      <p className="field__help">{t.teamName ?? "Takımı silinmiş"} · {t.authorName ?? "—"} · {when(t.createdAt)}</p>
                      <p className="devlog__body">{t.body}</p>
                      {t.reply && <p className="tickets__reply"><span className="field__help">Yanıt ({t.repliedAt ? when(t.repliedAt) : ""}):</span> {t.reply}</p>}
                      {t.status !== "closed" && (
                        <div className="payouts__actions payouts__actions--start">
                          <details className="payouts__fix" open={t.status === "open"}>
                            <summary>{t.reply ? "Yanıtı güncelle" : "Yanıtla"}<span className="sr-only">: {t.subject}</span></summary>
                            <ActionForm action={answerTicketAction} hidden={{ ticketId: t.id }} className="form">
                              <TextAreaField name="reply" label="Yanıt" maxLength={2000} defaultValue={t.reply ?? ""} />
                              <SubmitButton pendingText="Gönderiliyor…">Yanıtı gönder</SubmitButton>
                            </ActionForm>
                          </details>
                          <ActionForm action={closeTicketAction} hidden={{ ticketId: t.id }} className="inline-form"><SubmitButton variant="secondary" pendingText="…">Kapat<span className="sr-only">: {t.subject}</span></SubmitButton></ActionForm>
                        </div>
                      )}
                    </HudCard>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </main>
    </>
  );
}
