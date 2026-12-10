import type { Metadata } from "next";
import Link from "next/link";
import { drawInputsAction, hideInputAction, setInputsDeadlineAction } from "@/app/actions/creative";
import { DateTimeField } from "@/components/admin/ListEditor";
import { ChestItems } from "@/components/creative/ChestItems";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, Field, SubmitButton } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { KIND_LABEL, colorName } from "@/lib/creative";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { inputPool } from "@/server/services/creative";

export const metadata: Metadata = { title: "Girdiler" };
export const dynamic = "force-dynamic";

const fmt = (d: Date | null) => (d ? d.toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" }) : "—");

/** Organizatör: girdi son tarihi, moderasyon, takım sandıklarının dağıtımı (FR-09.1). */
export default async function CreativeAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser(`/yonetim/etkinlikler/${id}/girdiler`);
  const p = await orNotFound(inputPool(await getDb(), s.actor, id));
  const live = p.inputs.filter((i) => !i.hiddenAt && !i.outOfRange);
  const chestOpen = p.locked && !!p.drawnAt;
  return (
    <div className="teams">
      <div className="admin-grid">
        <HudCard title="Son tarih" badge={<span className={`badge ${p.open ? "badge--neon" : "badge--muted"}`}>{p.open ? "AÇIK" : "KAPANDI"}</span>}>
          <p>Girdiler kapanır: <strong>{fmt(p.deadline)}</strong>{!p.inputsCloseAt && p.deadline && <small className="field__help"> (tema açıklama anı)</small>} · Tema açıklama: <strong>{fmt(p.themeRevealAt)}</strong></p>
          <ActionForm action={setInputsDeadlineAction} hidden={{ eventId: id }} disabled={!!p.drawnAt}>
            <DateTimeField name="closesAt" label="Girdi son tarihi" initial={p.inputsCloseAt?.toISOString() ?? null} help="Boş bırakılırsa tema açıklama anında kapanır. Tema açıklamasından sonra olamaz." />
            <SubmitButton pendingText="Kaydediliyor…">Son tarihi kaydet</SubmitButton>
          </ActionForm>
          <p className="field__help">Kişi başı sayılar <Link href={`/yonetim/etkinlikler/${id}/ayarlar?sekme=girdiler`}>Yapılandırma merkezinde</Link>.</p>
        </HudCard>
        <HudCard title="Tamamlanma" badge={<span className="badge badge--cyan">{live.length} GİRDİ</span>}>
          <ProgressBar value={p.complete} max={Math.max(1, p.participants.length)} label={`${p.complete}/${p.participants.length} katılımcı tamamladı`} />
          {p.participants.length > 0 && (
            <details>
              <summary>Eksik olanlar ({p.participants.filter((x) => x.filled < p.required).length})</summary>
              <ul className="plain-list">{p.participants.filter((x) => x.filled < p.required).map((x) => <li key={x.userId}>{x.fullName} · {x.filled}/{p.required}</li>)}</ul>
            </details>
          )}
        </HudCard>
      </div>

      <HudCard title="Takım sandıkları" badge={<span className={`badge ${chestOpen ? "badge--neon" : p.drawnAt ? "badge--cyan" : "badge--muted"}`}>{chestOpen ? "AÇILDI" : p.drawnAt ? "DOLDURULDU" : "BOŞ"}</span>}>
        <p>Her takıma, kendi üyelerinin yazmadığı girdilerden <strong>{p.perTeam}</strong> tane çekilir (kavram → renk → cümle sırasıyla). Takımlar sandığı tema açıklandığında görür.</p>
        {!p.locked && (
          <ActionForm action={drawInputsAction} hidden={{ eventId: id }} disabled={p.open}>
            <SubmitButton pendingText="Dolduruluyor…">{p.drawnAt ? "Yeniden dağıt" : "Sandıkları doldur"}</SubmitButton>
            {p.open && <p className="field__help">Girdi süresi dolunca açılır.</p>}
            {p.drawnAt && <p className="field__help">Son dağıtım: {fmt(p.drawnAt)}. Yeniden dağıtmak öncekini siler.</p>}
          </ActionForm>
        )}
        {p.chests.length > 0 && (
          <div className="chest-grid">
            {p.chests.map((c) => (
              <section key={c.teamId} className="chest-card" aria-label={`${c.teamName} sandığı`}>
                <h3 className="chest-card__title"><Link href={`/takim?id=${c.teamId}`}>{c.teamName}</Link> <small>{c.items.length}/{p.perTeam}</small></h3>
                <ChestItems items={c.items.filter((i) => !i.hidden)} />
              </section>
            ))}
          </div>
        )}
      </HudCard>

      <HudCard title="Girdi havuzu" badge={<span className="badge badge--muted">YALNIZ ORGANİZATÖR</span>}>
        {p.inputs.length === 0 ? (
          <div className="checkin"><Dino pose="look" size={112} label="Etrafa bakan Dino" /><p>Henüz girdi yok. Katılımcılar /girdiler ekranından yazınca burada görünür.</p></div>
        ) : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Girdi havuzu">
            <table className="table">
              <thead><tr><th scope="col">Tür</th><th scope="col">Girdi</th><th scope="col">Yazan</th><th scope="col">Durum</th></tr></thead>
              <tbody>
                {p.inputs.map((i) => (
                  <tr key={i.id} className={i.hiddenAt ? "row--muted" : undefined}>
                    <td>{KIND_LABEL[i.kind]}</td>
                    <td>{i.kind === "color" ? <span className="color-cell"><span className="chest-item__swatch" style={{ background: i.value }} aria-hidden="true" />{colorName(i.value)} <small>{i.value}</small></span> : i.value}</td>
                    <td>{i.authorName}</td>
                    <td>
                      {i.hiddenAt ? <><span className="badge badge--brick">GİZLİ</span><br /><small className="field__help">{i.hiddenReason}</small></>
                        : i.outOfRange ? <span className="badge badge--muted">SAYI DIŞI</span>
                        : chestOpen ? <span className="badge badge--neon">YAYINDA</span>
                        : (
                          <details className="row-action">
                            <summary>Gizle</summary>
                            <ActionForm action={hideInputAction} hidden={{ eventId: id, inputId: i.id }} className="form form--tight">
                              <Field name="reason" label="Gerekçe" maxLength={200} help="Yazana gösterilmez; denetim kaydına girer." />
                              <SubmitButton variant="danger" pendingText="Gizleniyor…">Gizle</SubmitButton>
                            </ActionForm>
                          </details>
                        )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </HudCard>
    </div>
  );
}
