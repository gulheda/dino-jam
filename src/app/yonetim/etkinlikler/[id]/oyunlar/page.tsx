import type { Metadata } from "next";
import Link from "next/link";
import { setPublishedAction } from "@/app/actions/games";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, SubmitButton } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { GAME_STATUS_BADGE, GAME_STATUS_LABEL, slotName } from "@/lib/games";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { listEventGames } from "@/server/services/games";

export const metadata: Metadata = { title: "Oyunlar" };
export const dynamic = "force-dynamic";

/** Organizatör: teslimler ve yayın onayı (FR-12.2). */
export default async function GamesAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser(`/yonetim/etkinlikler/${id}/oyunlar`);
  const rows = await orNotFound(listEventGames(await getDb(), s.actor, id));
  const submitted = rows.filter((r) => r.status === "submitted" || r.status === "published").length;
  return (
    <div className="teams">
      <HudCard title="Teslimler" badge={<span className="badge badge--neon">{submitted}/{rows.length} KESİN</span>}>
        {rows.length === 0 ? (
          <div className="checkin">
            <Dino pose="look" size={112} label="Etrafa bakan Dino" />
            <p>Henüz takım yok. Önce <Link href={`/yonetim/etkinlikler/${id}/takimlar`}>Takımlar</Link> sekmesinden takımları kur.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">Takım</th><th scope="col">Oyun</th><th scope="col">Durum</th><th scope="col">Slot</th><th scope="col">Kesin sürüm</th><th scope="col"><span className="sr-only">İşlem</span></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.teamId}>
                    <td>{r.teamName}</td>
                    <td>{r.id ? <Link href={`/oyunlar/${r.id}`}>{r.title}</Link> : <span className="field__help">—</span>}</td>
                    <td>{r.status ? <span className={`badge ${GAME_STATUS_BADGE[r.status]}`}>{GAME_STATUS_LABEL[r.status]}</span> : <span className="badge badge--muted">KAYIT YOK</span>}</td>
                    <td>{r.versions}</td>
                    <td>{r.finalNumber ? slotName(r.finalNumber) : "—"}</td>
                    <td>
                      {r.id && r.status === "submitted" && (
                        <ActionForm action={setPublishedAction} hidden={{ eventId: id, gameId: r.id, publish: "1" }} className="inline-form">
                          <SubmitButton pendingText="…">Yayınla</SubmitButton>
                        </ActionForm>
                      )}
                      {r.id && r.status === "published" && (
                        <ActionForm action={setPublishedAction} hidden={{ eventId: id, gameId: r.id, publish: "0" }} className="inline-form">
                          <SubmitButton pendingText="…" variant="secondary">Yayından kaldır</SubmitButton>
                        </ActionForm>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="field__help">Yalnızca takımın kesinleştirdiği sürüm yayınlanır. Yayındaki oyun herkese açık oyun sayfasında oynanır.</p>
      </HudCard>
    </div>
  );
}
