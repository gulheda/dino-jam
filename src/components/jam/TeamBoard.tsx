import { addDevlogAction, closeTicketAction, createTaskAction, deleteTaskAction, openTicketAction, setTaskStatusAction } from "@/app/actions/jam";
import { ActionForm, Field, SelectField, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { TASK_COLUMNS, TICKET_STATUS } from "@/lib/jam";
import type { teamBoard } from "@/server/services/jam";

type Board = Awaited<ReturnType<typeof teamBoard>>;
const when = (d: Date) => d.toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

/** SCR-11 pano: görevler, devlog, destek. Üye değilse (organizatör izlemesi) ya da jam bittiyse salt okunur. */
export function TeamBoard({ b, members }: { b: Board; members: { userId: string; fullName: string }[] }) {
  const write = b.member && !b.closed;
  const teamId = b.team.id;
  return (
    <div className="board">
      {b.closed && <p className="field__help">Jam bitti; pano salt okunur.</p>}
      {!b.member && <p className="field__help">İzleme görünümü: yalnızca takım üyeleri değişiklik yapabilir.</p>}

      <section aria-labelledby="gorevler">
        <h2 id="gorevler" className="hud-title">Görevler</h2>
        {write && (
          <ActionForm action={createTaskAction} hidden={{ teamId }} className="form form--row">
            <Field name="title" label="Görev" maxLength={120} />
            <SelectField name="assigneeId" label="Atanan" required={false} options={members.map((m) => [m.userId, m.fullName] as [string, string])} />
            <SubmitButton pendingText="Ekleniyor…">Görev ekle</SubmitButton>
          </ActionForm>
        )}
        <div className="kanban">
          {TASK_COLUMNS.map(([key, label], ci) => {
            const items = b.tasks.filter((t) => t.status === key);
            return (
              <div key={key} className="kanban__col" role="group" aria-label={`${label}: ${items.length} görev`}>
                <h3 className="kanban__head">{label} <span className="font-mono">{items.length}</span></h3>
                {items.length === 0 ? <p className="field__help">Boş</p> : (
                  <ul className="kanban__list">
                    {items.map((t) => (
                      <li key={t.id} className="kanban__card">
                        <span className="kanban__title">{t.title}</span>
                        {t.assigneeName && <span className="field__help">{t.assigneeName}</span>}
                        {write && (
                          <div className="kanban__actions">
                            {ci > 0 && <ActionForm action={setTaskStatusAction} hidden={{ taskId: t.id, status: TASK_COLUMNS[ci - 1]![0] }} className="inline-form"><SubmitButton variant="secondary" pendingText="…">←<span className="sr-only"> {t.title}: {TASK_COLUMNS[ci - 1]![1]} sütununa taşı</span></SubmitButton></ActionForm>}
                            {ci < 2 && <ActionForm action={setTaskStatusAction} hidden={{ taskId: t.id, status: TASK_COLUMNS[ci + 1]![0] }} className="inline-form"><SubmitButton variant="secondary" pendingText="…">→<span className="sr-only"> {t.title}: {TASK_COLUMNS[ci + 1]![1]} sütununa taşı</span></SubmitButton></ActionForm>}
                            <ActionForm action={deleteTaskAction} hidden={{ taskId: t.id }} className="inline-form"><SubmitButton variant="danger" pendingText="…">Sil<span className="sr-only">: {t.title}</span></SubmitButton></ActionForm>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="payouts__grid">
        <HudCard title="Devlog" badge={<span className="badge badge--muted">{b.devlogs.length}</span>}>
          {write && (
            <ActionForm action={addDevlogAction} hidden={{ teamId }} className="form">
              <TextAreaField name="body" label="Bugün ne yaptınız?" minLength={10} maxLength={2000} help="Takımın ve organizatörler görür." />
              <SubmitButton pendingText="Paylaşılıyor…">Paylaş</SubmitButton>
            </ActionForm>
          )}
          {b.devlogs.length === 0 ? <p className="field__help">Henüz devlog yok.</p> : (
            <ol className="devlog">
              {b.devlogs.map((d) => <li key={d.id}><p className="field__help">{d.authorName ?? "—"} · {when(d.createdAt)}</p><p className="devlog__body">{d.body}</p></li>)}
            </ol>
          )}
        </HudCard>

        <HudCard title="Destek" badge={<span className="badge badge--muted">{b.tickets.filter((t) => t.status === "open").length} AÇIK</span>}>
          {b.member && (
            <ActionForm action={openTicketAction} hidden={{ teamId }} className="form">
              <Field name="subject" label="Konu" maxLength={120} />
              <TextAreaField name="body" label="Sorun" minLength={10} maxLength={2000} help="Eğitmenler ve organizatörler görür." />
              <SubmitButton variant="secondary" pendingText="Gönderiliyor…">Talep aç</SubmitButton>
            </ActionForm>
          )}
          {b.tickets.length === 0 ? <p className="field__help">Talep yok.</p> : (
            <ul className="tickets">
              {b.tickets.map((t) => {
                const [cls, lab] = TICKET_STATUS[t.status];
                return (
                  <li key={t.id}>
                    <div className="tickets__head"><strong>{t.subject}</strong><span className={`badge ${cls}`}>{lab}</span></div>
                    <p className="devlog__body">{t.body}</p>
                    {t.reply && <p className="tickets__reply"><span className="field__help">Yanıt:</span> {t.reply}</p>}
                    {b.member && t.status !== "closed" && <ActionForm action={closeTicketAction} hidden={{ ticketId: t.id }} className="inline-form"><SubmitButton variant="secondary" pendingText="…">Kapat<span className="sr-only">: {t.subject}</span></SubmitButton></ActionForm>}
                  </li>
                );
              })}
            </ul>
          )}
        </HudCard>
      </div>
    </div>
  );
}
