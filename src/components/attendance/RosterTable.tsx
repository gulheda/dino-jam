"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { markAttendanceAction } from "@/app/actions/attendance";
import { Alert } from "@/components/ui/Form";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ATTENDANCE_LABEL } from "@/lib/attendance";

type Row = { userId: string; fullName: string; status: string | null; method: string | null; changes: number };
const BUTTONS = [["present", "Geldi"], ["late", "Geç"], ["excused", "Mazeretli"], ["absent", "Gelmedi"]] as const;

/** SCR-09 manuel yoklama listesi: hızlı durum düğmeleri, değişiklik sayısı. */
export function RosterTable({ sessionId, rows }: { sessionId: string; rows: Row[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const mark = (r: Row, status: string) => start(async () => {
    setBusy(`${r.userId}:${status}`);
    const res = await markAttendanceAction(sessionId, r.userId, status);
    setBusy(null);
    setMsg(res.ok ? { tone: "ok", text: `${r.fullName}: ${ATTENDANCE_LABEL[status]![1]}` } : { tone: "error", text: res.error });
    router.refresh();
  });

  return (
    <>
      <div aria-live="polite">{msg && <Alert tone={msg.tone}>{msg.text}</Alert>}</div>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Yoklama listesi">
        <table className="table roster">
          <thead><tr><th scope="col">Katılımcı</th><th scope="col">Durum</th><th scope="col">İşaretle</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const [tone, label] = r.status ? ATTENDANCE_LABEL[r.status]! : ["pending" as const, "BEKLENİYOR"];
              return (
                <tr key={r.userId}>
                  <td><strong>{r.fullName}</strong></td>
                  <td><StatusBadge status={tone} label={label} /> {r.method && <span className="field__help">{r.method === "qr" ? "QR" : "manuel"}{r.changes > 0 && ` · geçmiş (${r.changes})`}</span>}</td>
                  <td>
                    <div className="roster__btns" role="group" aria-label={`${r.fullName} için yoklama`}>
                      {BUTTONS.map(([v, l]) => (
                        <button key={v} type="button" className={`pixel-btn table__btn ${r.status === v ? "pixel-btn--primary" : "pixel-btn--secondary"}`}
                          aria-pressed={r.status === v} disabled={pending} aria-busy={busy === `${r.userId}:${v}`} onClick={() => mark(r, v)}>{l}</button>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
