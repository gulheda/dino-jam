import type { Metadata } from "next";
import Link from "next/link";
import { commitTeamsAction, moveMemberAction, resetTeamsAction } from "@/app/actions/teams";
import { SkillBadge } from "@/components/teams/SkillBadge";
import { ActionForm, Alert, CheckField, SelectField, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { Dino } from "@/components/ui/Dino";
import { HudCard } from "@/components/ui/HudCard";
import { shortDate } from "@/lib/format";
import { SKILL_LABEL, TEAM_ACTION_LABEL, type SkillKey } from "@/lib/teams";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { listTeams, previewTeams } from "@/server/services/teams";

export const metadata: Metadata = { title: "Takımlar" };
export const dynamic = "force-dynamic";

const newSeed = () => Math.floor(Math.random() * 2_000_000_000) + 1;

type Member = { userId: string; fullName: string; skill: SkillKey | null };

function MoveForm({ eventId, m, teams, current }: { eventId: string; m: Member; teams: { id: string; name: string; size: number }[]; current: string | null }) {
  const opts: [string, string][] = [
    ...teams.filter((t) => t.id !== current).map((t) => [t.id, `${t.name} (${t.size} kişi)`] as [string, string]),
    ...(current ? [["none", "Takımdan çıkar"] as [string, string]] : []),
  ];
  return (
    <details className="payouts__fix">
      <summary>{current ? "Taşı / çıkar" : "Takıma ekle"}<span className="sr-only">: {m.fullName}</span></summary>
      <ActionForm action={moveMemberAction} hidden={{ eventId, userId: m.userId }} className="form">
        <SelectField name="to" label="Hedef" options={opts} />
        <TextAreaField name="reason" label="Gerekçe" maxLength={500} help="Geçmişe ve denetim kaydına yazılır." />
        <SubmitButton variant="secondary" pendingText="Kaydediliyor…">Kaydet</SubmitButton>
      </ActionForm>
    </details>
  );
}

function SkillSummary({ skills, total }: { skills: Record<SkillKey | "none", number>; total: number }) {
  return (
    <HudCard title="Beceri dağılımı" badge={<span className="badge badge--muted">{total} KATILIMCI</span>}>
      <ul className="skill-counts">
        {(Object.keys(SKILL_LABEL) as SkillKey[]).map((k) => <li key={k}><SkillBadge skill={k} /> <span className="font-mono">{skills[k]}</span></li>)}
      </ul>
      {skills.none > 0 && <p className="field__help">{skills.none} katılımcı jam rolünü seçmedi; bu kişiler kalan yerlere dağıtılır. Panelden rollerini seçmelerini isteyebilirsin.</p>}
    </HudCard>
  );
}

export default async function TeamsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tohum?: string }> }) {
  const { id } = await params;
  const { tohum } = await searchParams;
  const s = await requireUser(`/yonetim/etkinlikler/${id}/takimlar`);
  const db = await getDb();
  const data = await orNotFound(listTeams(db, s.actor, id));
  const { rule } = data;
  const ruleCard = (
    <HudCard title="Kural">
      <dl className="kv">
        <div><dt>Takım boyu</dt><dd className="font-mono">{rule.minSize}–{rule.maxSize} kişi</dd></div>
        <div><dt>Takım başına tasarımcı</dt><dd className="font-mono">en az {rule.minDesigners}</dd></div>
      </dl>
      <Link className="field__help" href={`/yonetim/etkinlikler/${id}/ayarlar?sekme=takim`}>Kuralı Yapılandırma merkezinde değiştir</Link>
    </HudCard>
  );

  if (data.teams.length === 0) {
    const parsed = Number(tohum);
    const seed = Number.isInteger(parsed) && parsed > 0 ? parsed : newSeed();
    const p = await previewTeams(db, s.actor, id, seed);
    const r = p.result;
    return (
      <div className="teams">
        <div className="payouts__grid">{ruleCard}<SkillSummary skills={p.skills} total={p.total} /></div>
        {r.ok ? (
          <section aria-labelledby="onizleme">
            <div className="payouts__head">
              <h2 id="onizleme" className="hud-title">Ön izleme · {r.teams.length} takım</h2>
              <div className="payouts__actions">
                <Link className="pixel-btn pixel-btn--secondary" href={`?tohum=${newSeed()}`}>Yeniden oluştur</Link>
                <ActionForm action={commitTeamsAction} hidden={{ eventId: id, seed: String(seed) }} className="inline-form">
                  <SubmitButton pendingText="Kaydediliyor…">Onayla ve takımları kaydet</SubmitButton>
                </ActionForm>
              </div>
            </div>
            <p className="field__help">Bu dağıtım henüz kaydedilmedi. Kaydettiğinde ekranda gördüğün takımlar aynen oluşur. Tohum: <span className="font-mono">{seed}</span></p>
            <div className="team-grid">
              {r.teams.map((t, ti) => (
                <HudCard key={t.name} title={t.name} badge={<span className="badge badge--muted">{t.members.length} KİŞİ</span>}>
                  <ul className="team-members">
                    {t.members.map((m, mi) => <li key={m.userId} className="deal" style={{ ["--deal" as string]: ti + mi * r.teams.length }}><span>{m.fullName}</span><SkillBadge skill={m.skill} /></li>)}
                  </ul>
                </HudCard>
              ))}
            </div>
          </section>
        ) : (
          <div className="empty">
            <Dino pose="scratch" size={112} label="Başını kaşıyan Dino" />
            <Alert tone="error">{r.reason}</Alert>
            {p.total > 0 && <Link className="pixel-btn pixel-btn--secondary" href={`/yonetim/etkinlikler/${id}/ayarlar?sekme=takim`}>Kuralı değiştir</Link>}
          </div>
        )}
        <History rows={data.history} />
      </div>
    );
  }

  const opts = data.teams.map((t) => ({ id: t.id, name: t.name, size: t.members.length }));
  return (
    <div className="teams">
      <div className="payouts__grid">{ruleCard}<SkillSummary skills={data.skills} total={data.total} /></div>
      <section aria-labelledby="takimlar">
        <h2 id="takimlar" className="hud-title">Takımlar · {data.teams.length}</h2>
        <div className="team-grid">
          {data.teams.map((t) => {
            const full = t.members.length >= rule.maxSize; const thin = t.members.length < rule.minSize;
            return (
              <HudCard key={t.id} title={t.name} badge={<span className={`badge ${thin ? "badge--brick" : full ? "badge--cyan" : "badge--muted"}`}>{t.members.length}/{rule.maxSize}{thin ? " · AZ" : full ? " · DOLU" : ""}</span>}>
                {t.members.length === 0 ? <p className="field__help">Bu takımda kimse yok.</p> : (
                  <ul className="team-members">
                    {t.members.map((m) => <li key={m.userId}><span>{m.fullName}</span><SkillBadge skill={m.skill} /><MoveForm eventId={id} m={m} teams={opts} current={t.id} /></li>)}
                  </ul>
                )}
              </HudCard>
            );
          })}
        </div>
      </section>
      <section aria-labelledby="takimsiz">
        <h2 id="takimsiz" className="hud-title">Takımsız katılımcılar · {data.unassigned.length}</h2>
        {data.unassigned.length === 0 ? <p className="field__help">Herkes bir takımda.</p> : (
          <ul className="team-members team-members--loose">
            {data.unassigned.map((m) => <li key={m.userId}><span>{m.fullName}</span><SkillBadge skill={m.skill} /><MoveForm eventId={id} m={m} teams={opts} current={null} /></li>)}
          </ul>
        )}
      </section>
      <History rows={data.history} />
      <HudCard title="Takımları sıfırla">
        <p className="field__help">Tüm takımlar silinir ve yeniden oluşturabilirsin. Değişiklik geçmişi korunur.</p>
        <ActionForm action={resetTeamsAction} hidden={{ eventId: id }} className="form">
          <TextAreaField name="reason" label="Gerekçe" maxLength={500} />
          <CheckField name="confirm" label={`${data.teams.length} takımın silineceğini anladım.`} />
          <SubmitButton variant="danger" pendingText="Sıfırlanıyor…">Takımları sıfırla</SubmitButton>
        </ActionForm>
      </HudCard>
    </div>
  );
}

function History({ rows }: { rows: Awaited<ReturnType<typeof listTeams>>["history"] }) {
  const shown = rows.filter((h) => h.action !== "generated");
  const gen = rows.filter((h) => h.action === "generated");
  return (
    <section aria-labelledby="gecmis">
      <h2 id="gecmis" className="hud-title">Geçmiş</h2>
      {rows.length === 0 ? <p className="field__help">Henüz değişiklik yok.</p> : (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Takım değişiklik geçmişi">
          <table className="table">
            <thead><tr><th scope="col">Zaman</th><th scope="col">İşlem</th><th scope="col">Kişi</th><th scope="col">Eski → yeni</th><th scope="col">Gerekçe</th><th scope="col">Yapan</th></tr></thead>
            <tbody>
              {shown.map((h) => (
                <tr key={h.id}>
                  <td>{shortDate(h.changedAt)}</td>
                  <td>{TEAM_ACTION_LABEL[h.action]}</td>
                  <td>{h.userName ?? "Tüm takımlar"}</td>
                  <td>{h.action === "reset" ? "—" : `${h.fromTeam ?? "takımsız"} → ${h.toTeam ?? "takımsız"}`}</td>
                  <td>{h.reason ?? "—"}</td>
                  <td>{h.changedByName ?? "—"}</td>
                </tr>
              ))}
              {gen.length > 0 && <tr><td>{shortDate(gen[0]!.changedAt)}</td><td>Oluşturuldu</td><td colSpan={2}>{gen.length} atama (otomatik dağıtım)</td><td>—</td><td>{gen[0]!.changedByName ?? "—"}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
