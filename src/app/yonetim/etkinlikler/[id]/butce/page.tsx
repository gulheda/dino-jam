import type { Metadata } from "next";
import Link from "next/link";
import {
  addCateringAction, addEntryAction, addInventoryAction, addSponsorAction, deleteCateringAction, deleteEntryAction, deleteInventoryAction,
  deleteSponsorAction, updateInventoryAction, updateSponsorAction,
} from "@/app/actions/budget";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, CheckField, Field, SelectField, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, INVENTORY_CATEGORIES, INVENTORY_STATUS, MEALS, SPONSOR_TIERS } from "@/lib/budget";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { budgetBoard } from "@/server/services/budget";
import { formatTl } from "@/server/services/payouts";

export const metadata: Metadata = { title: "Sponsor, bütçe ve envanter" };
export const dynamic = "force-dynamic";

const tl = (k: number) => `${formatTl(k)} TL`;
const day = (d: Date) => d.toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Istanbul" });
const dayTime = (d: Date) => d.toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
const opts = <T extends Record<string, string>>(o: T) => Object.entries(o) as [string, string][];

function Empty({ text }: { text: string }) {
  return <div className="player__empty"><Dino pose="look" size={56} label="Etrafa bakan Dino" /><p>{text}</p></div>;
}

/** Para için ProgressBar'ın "değer/en çok" yazısı yerine tutar ve pay. */
function CostBar({ label, kurus, total }: { label: string; kurus: number; total: number }) {
  const pct = total > 0 ? Math.round((kurus / total) * 100) : 0;
  return (
    <div className="xp">
      <div className="xp__label"><span>{label}</span><span className="font-mono">{tl(kurus)} · %{pct}</span></div>
      <div className="xp__track" role="img" aria-label={`${label}: ${tl(kurus)}, giderin yüzde ${pct}'i`}><div className="xp__fill" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

function Delete({ action, eventId, id, label }: { action: typeof deleteEntryAction; eventId: string; id: string; label: string }) {
  return (
    <ActionForm action={action} hidden={{ eventId, id }} className="inline-form">
      <SubmitButton variant="danger" pendingText="…">{label}</SubmitButton>
    </ActionForm>
  );
}

/** SCR-28 Sponsor, bütçe ve envanter (FR-17.1). Maliyet raporu Raporlar sekmesinde ve dışa aktarmada da var. */
export default async function BudgetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser(`/yonetim/etkinlikler/${id}/butce`);
  const b = await orNotFound(budgetBoard(await getDb(), s.actor, id));
  const t = b.totals;
  const hid = { eventId: id };
  const ro = b.readOnly;
  const sponsorOpts: [string, string][] = b.sponsors.map((x) => [x.id, x.name]);
  const staffOpts: [string, string][] = b.staff.map((x) => [x.id, x.fullName]);
  const entryOpts: [string, string][] = [
    ...opts(EXPENSE_CATEGORIES).map(([k, v]): [string, string] => [`expense:${k}`, `Gider · ${v}`]),
    ...opts(INCOME_CATEGORIES).map(([k, v]): [string, string] => [`income:${k}`, `Gelir · ${v}`]),
  ];
  const kpis: [string, string, string?][] = [
    ["Toplam gelir", tl(t.incomeKurus)],
    ["Toplam gider", tl(t.expenseKurus)],
    ["Bakiye", tl(t.balanceKurus), t.balanceKurus < 0 ? "is-neg" : "is-pos"],
    ["Katılımcı başına", t.perParticipantKurus === null ? "—" : tl(t.perParticipantKurus)],
  ];
  return (
    <div className="budget">
      <div className="report__head">
        <p className="eyebrow">SCR-28 · Sponsor, bütçe ve envanter</p>
        <nav className="report__export" aria-label="Bölümler">
          <a className="chip" href="#sponsorlar">Sponsorlar</a><a className="chip" href="#gelir-gider">Gelir / gider</a>
          <a className="chip" href="#envanter">Envanter</a><a className="chip" href="#ikram">İkram</a>
        </nav>
      </div>

      <section id="ozet" aria-label="Özet" className="budget__kpis">
        {kpis.map(([label, value, tone]) => (
          <HudCard key={label} title={label}><p className={`stat stat--money ${tone ?? ""}`}>{value}</p></HudCard>
        ))}
      </section>

      <div className="budget__split">
        <HudCard title="Maliyet kalemleri" badge={<Link className="badge badge--cyan" href={`/yonetim/etkinlikler/${id}/raporlar`}>Rapor ve dışa aktarma</Link>}>
          {t.costLines.length === 0 ? <Empty text="Henüz gider yok. Gider, envanter alımı, ikram ya da onaylı hakediş girildikçe burada toplanır." /> : (
            <ul className="budget__lines">
              {t.costLines.map((l) => (
                <li key={l.key}>
                  <CostBar label={l.label} kurus={l.kurus} total={t.expenseKurus} />
                </li>
              ))}
            </ul>
          )}
        </HudCard>
        <HudCard title="Gelir ve ayni destek">
          <dl className="budget__dl">
            <div><dt>Sponsor nakit katkısı</dt><dd>{tl(t.sponsorCashKurus)}</dd></div>
            {t.income.map((i) => <div key={i.key}><dt>{i.label}</dt><dd>{tl(i.kurus)}</dd></div>)}
          </dl>
          {t.inKind.length > 0 && (
            <>
              <p className="hud-title budget__sub">Ayni destekler (gidere yazılmaz)</p>
              <ul className="budget__inkind">{t.inKind.map((k, i) => <li key={i}><strong>{k.source}:</strong> {k.what}</li>)}</ul>
            </>
          )}
        </HudCard>
      </div>

      {/* ── Sponsorlar ── */}
      <section id="sponsorlar" aria-labelledby="bt-sp" className="budget__section">
        <h2 id="bt-sp" className="section-title">Sponsorlar</h2>
        {b.sponsors.length === 0 ? <Empty text="Henüz sponsor yok. İlk sponsoru aşağıdan ekle; vitrinde görünmesini sen seçersin." /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Sponsor</th><th>Seviye</th><th className="num">Nakit</th><th>Ayni destek</th><th>Vitrin</th>{!ro && <th>İşlem</th>}</tr></thead>
              <tbody>
                {b.sponsors.map((x) => (
                  <tr key={x.id}>
                    <td>{x.websiteUrl ? <a href={x.websiteUrl} rel="noopener noreferrer sponsored" target="_blank">{x.name}</a> : x.name}</td>
                    <td>{SPONSOR_TIERS[x.tier]}</td>
                    <td className="num">{tl(x.cashKurus)}</td>
                    <td className="budget__wrap">{x.inKind || "—"}</td>
                    <td>{x.isPublic ? <span className="badge badge--neon">GÖRÜNÜR</span> : <span className="badge badge--muted">GİZLİ</span>}</td>
                    {!ro && (
                      <td className="budget__actions">
                        <details className="budget__edit">
                          <summary>Düzenle</summary>
                          <ActionForm action={updateSponsorAction} hidden={{ ...hid, id: x.id }}>
                            <Field name="name" label="Ad" maxLength={80} defaultValue={x.name} />
                            <SelectField name="tier" label="Seviye" options={opts(SPONSOR_TIERS)} defaultValue={x.tier} />
                            <Field name="websiteUrl" label="Web adresi" type="url" required={false} defaultValue={x.websiteUrl ?? ""} />
                            <Field name="cash" label="Nakit katkı (TL)" required={false} inputMode="text" defaultValue={formatTl(x.cashKurus)} />
                            <TextAreaField name="inKind" label="Ayni destek" required={false} maxLength={300} defaultValue={x.inKind} />
                            <CheckField name="isPublic" label="Vitrinde göster" required={false} defaultValue={x.isPublic ? "on" : ""} />
                            <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>
                          </ActionForm>
                        </details>
                        <Delete action={deleteSponsorAction} eventId={id} id={x.id} label="Sil" />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!ro && (
          <HudCard title="Sponsor ekle" className="budget__form">
            <ActionForm action={addSponsorAction} hidden={hid} className="form budget__grid">
              <Field name="name" label="Sponsor adı" maxLength={80} />
              <SelectField name="tier" label="Seviye" options={opts(SPONSOR_TIERS)} />
              <Field name="websiteUrl" label="Web adresi" type="url" required={false} help="https:// ile başlamalı." />
              <Field name="cash" label="Nakit katkı (TL)" required={false} help="Örn. 10.000 ya da 2500,50" />
              <TextAreaField name="inKind" label="Ayni destek" required={false} maxLength={300} help="Örn. 2 VR gözlük, 40 tişört." />
              <CheckField name="isPublic" label="Vitrinde göster (yalnızca ad ve seviye; tutar gösterilmez)" required={false} defaultValue="on" />
              <SubmitButton pendingText="Ekleniyor…">Sponsor ekle</SubmitButton>
            </ActionForm>
          </HudCard>
        )}
      </section>

      {/* ── Gelir / gider ── */}
      <section id="gelir-gider" aria-labelledby="bt-gg" className="budget__section">
        <h2 id="bt-gg" className="section-title">Gelir / gider</h2>
        {b.entries.length === 0 ? <Empty text="Kayıt yok. Mekân, baskı, ödül gibi giderleri ve üniversite desteği gibi gelirleri buraya gir." /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Tarih</th><th>Tür</th><th>Kategori</th><th>Açıklama</th><th className="num">Tutar</th>{!ro && <th>İşlem</th>}</tr></thead>
              <tbody>
                {b.entries.map((e) => (
                  <tr key={e.id}>
                    <td>{day(e.occurredOn)}</td>
                    <td>{e.kind === "income" ? <span className="badge badge--neon">GELİR</span> : <span className="badge badge--brick">GİDER</span>}</td>
                    <td>{e.kind === "income" ? INCOME_CATEGORIES[e.category as keyof typeof INCOME_CATEGORIES] : EXPENSE_CATEGORIES[e.category as keyof typeof EXPENSE_CATEGORIES]}</td>
                    <td className="budget__wrap">{e.title}{e.sponsorName ? ` · ${e.sponsorName}` : ""}{e.note ? <small className="budget__note">{e.note}</small> : null}</td>
                    <td className="num">{e.kind === "income" ? "+" : "−"}{tl(e.amountKurus)}</td>
                    {!ro && <td><Delete action={deleteEntryAction} eventId={id} id={e.id} label="Sil" /></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!ro && (
          <HudCard title="Kayıt ekle" className="budget__form">
            <ActionForm action={addEntryAction} hidden={hid} className="form budget__grid">
              <SelectField name="category" label="Tür ve kategori" options={entryOpts} />
              <Field name="title" label="Açıklama" maxLength={120} />
              <Field name="amount" label="Tutar (TL)" help="Örn. 1.250,50" />
              <Field name="occurredOn" label="Tarih" type="date" />
              {sponsorOpts.length > 0 && <SelectField name="sponsorId" label="İlgili sponsor" options={sponsorOpts} required={false} />}
              <Field name="note" label="Not" required={false} maxLength={300} />
              <SubmitButton pendingText="Ekleniyor…">Kaydet</SubmitButton>
            </ActionForm>
          </HudCard>
        )}
      </section>

      {/* ── Envanter ── */}
      <section id="envanter" aria-labelledby="bt-env" className="budget__section">
        <h2 id="bt-env" className="section-title">Envanter ve görev dağılımı</h2>
        {b.inventory.length === 0 ? <Empty text="Envanter boş. Kablo, masa, ödül, tişört gibi malzemeleri ve sorumlularını ekle." /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Malzeme</th><th>Kategori</th><th className="num">Maliyet</th><th>Kaynak</th><th>Yer</th><th>Durum · miktar · sorumlu</th></tr></thead>
              <tbody>
                {b.inventory.map((i) => (
                  <tr key={i.id}>
                    <td>{i.name}</td>
                    <td>{INVENTORY_CATEGORIES[i.category]}</td>
                    <td className="num">{i.unitCostKurus === null ? "—" : tl(i.unitCostKurus * i.quantity)}</td>
                    <td>{i.sponsorName ?? (i.unitCostKurus === null ? "Bağış / mevcut" : "Satın alma")}</td>
                    <td>{i.location || "—"}</td>
                    <td className="budget__actions">
                      {ro ? `${INVENTORY_STATUS[i.status]} · ${i.quantity} ${i.unit} · ${i.responsible ?? "—"}` : (
                        <ActionForm action={updateInventoryAction} hidden={{ ...hid, id: i.id }} className="budget__row-form">
                          <select key={`s-${i.status}`} name="status" defaultValue={i.status} aria-label={`${i.name} durumu`} className="field__input">
                            {opts(INVENTORY_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                          </select>
                          <input key={`q-${i.quantity}`} name="quantity" type="number" min={0} defaultValue={i.quantity} aria-label={`${i.name} miktarı (${i.unit})`} className="field__input budget__qty" />
                          <select key={`r-${i.responsibleId ?? ""}`} name="responsibleId" defaultValue={i.responsibleId ?? ""} aria-label={`${i.name} sorumlusu`} className="field__input">
                            <option value="">Sorumlu yok</option>
                            {staffOpts.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                          </select>
                          <SubmitButton variant="secondary" pendingText="…">Kaydet</SubmitButton>
                        </ActionForm>
                      )}
                      {!ro && <Delete action={deleteInventoryAction} eventId={id} id={i.id} label="Sil" />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!ro && (
          <HudCard title="Malzeme ekle" className="budget__form">
            <ActionForm action={addInventoryAction} hidden={hid} className="form budget__grid">
              <Field name="name" label="Malzeme" maxLength={80} />
              <SelectField name="category" label="Kategori" options={opts(INVENTORY_CATEGORIES)} />
              <Field name="quantity" label="Miktar" type="number" min={0} />
              <Field name="unit" label="Birim" required={false} maxLength={20} help="Varsayılan: adet" />
              <Field name="unitCost" label="Birim maliyet (TL)" required={false} help="Boş bırakılırsa bağış ya da mevcut sayılır; gidere yazılmaz." />
              {sponsorOpts.length > 0 && <SelectField name="sponsorId" label="Sponsor karşıladı" options={sponsorOpts} required={false} help="Sponsorlu malzeme gidere yazılmaz." />}
              <SelectField name="responsibleId" label="Sorumlu" options={staffOpts} required={false} help="Etkinlik ekibinden biri." />
              <Field name="location" label="Yer" required={false} maxLength={80} />
              <SubmitButton pendingText="Ekleniyor…">Envantere ekle</SubmitButton>
            </ActionForm>
          </HudCard>
        )}
      </section>

      {/* ── İkram ── */}
      <section id="ikram" aria-labelledby="bt-ik" className="budget__section">
        <h2 id="bt-ik" className="section-title">İkram planı</h2>
        {b.catering.length === 0 ? <Empty text="İkram planı boş. Öğünleri, kişi sayısını ve kişi başı maliyeti gir." /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Zaman</th><th>Öğün</th><th className="num">Kişi</th><th className="num">Kişi başı</th><th className="num">Toplam</th><th>Tedarikçi / sponsor</th>{!ro && <th>İşlem</th>}</tr></thead>
              <tbody>
                {b.catering.map((c) => (
                  <tr key={c.id}>
                    <td>{dayTime(c.servedAt)}</td>
                    <td>{MEALS[c.meal]}</td>
                    <td className="num">{c.headcount}</td>
                    <td className="num">{tl(c.unitCostKurus)}</td>
                    <td className="num">{c.sponsorName ? <span className="badge badge--neon">SPONSORLU</span> : tl(c.totalKurus)}</td>
                    <td className="budget__wrap">{[...new Set([c.supplier, c.sponsorName].filter(Boolean))].join(" · ") || "—"}</td>
                    {!ro && <td><Delete action={deleteCateringAction} eventId={id} id={c.id} label="Sil" /></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!ro && (
          <HudCard title="Öğün ekle" className="budget__form">
            <ActionForm action={addCateringAction} hidden={hid} className="form budget__grid">
              <Field name="servedAt" label="Zaman" type="datetime-local" />
              <SelectField name="meal" label="Öğün" options={opts(MEALS)} />
              <Field name="headcount" label="Kişi sayısı" type="number" min={1} />
              <Field name="unitCost" label="Kişi başı maliyet (TL)" required={false} />
              <Field name="supplier" label="Tedarikçi" required={false} maxLength={80} />
              {sponsorOpts.length > 0 && <SelectField name="sponsorId" label="Sponsor karşıladı" options={sponsorOpts} required={false} />}
              <SubmitButton pendingText="Ekleniyor…">Plana ekle</SubmitButton>
            </ActionForm>
          </HudCard>
        )}
      </section>
    </div>
  );
}
