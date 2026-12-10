import type { Metadata } from "next";
import Link from "next/link";
import { deleteAnnouncementAction, resetTemplateAction, saveAnnouncementAction, saveTemplateAction } from "@/app/actions/notifications";
import { DateTimeField } from "@/components/admin/ListEditor";
import { AudienceChecks } from "@/components/notifications/AudienceChecks";
import { TemplateEditor } from "@/components/notifications/TemplateEditor";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, Alert, CheckField, Field, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { ROLE_LABEL } from "@/lib/format";
import { requireUser } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { getAnnouncementForEdit, listAnnouncementsAdmin, listTemplates } from "@/server/services/notifications";
import { AUDIENCE_ROLES } from "@/server/services/notifications.schema";

export const metadata: Metadata = { title: "Duyurular" };
export const dynamic = "force-dynamic";

const fmt = (d: Date | null) => (d ? d.toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" }) : "—");
const STATE = { draft: ["TASLAK", "badge--muted"], scheduled: ["PLANLI", "badge--cyan"], published: ["YAYINDA", "badge--neon"] } as const;
const AUD: [string, string][] = AUDIENCE_ROLES.map((r) => [r, ROLE_LABEL[r] ?? r]);

/** SCR-27: duyurular ve e-posta şablonları (FR-14.1, FR-14.2). */
export default async function AnnouncementsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sekme?: string; duzenle?: string; sablon?: string; kayit?: string }> }) {
  const [{ id }, q] = await Promise.all([params, searchParams]);
  const s = await requireUser(`/yonetim/etkinlikler/${id}/duyurular`);
  const db = await getDb();
  const tab = q.sekme === "sablonlar" ? "sablonlar" : "duyurular";
  const base = `/yonetim/etkinlikler/${id}/duyurular`;
  return (
    <div className="teams">
      <nav className="subtabs" aria-label="Duyuru bölümleri">
        <Link href={base} className="subtabs__tab" aria-current={tab === "duyurular" ? "page" : undefined}>Duyurular</Link>
        <Link href={`${base}?sekme=sablonlar`} className="subtabs__tab" aria-current={tab === "sablonlar" ? "page" : undefined}>E-posta şablonları</Link>
        <Link href={`/yonetim/etkinlikler/${id}/ayarlar?sekme=hatirlatma`} className="subtabs__tab">Hatırlatmalar ↗</Link>
      </nav>
      {q.kayit && <Alert tone="ok">{q.kayit}</Alert>}
      {tab === "duyurular" ? await Announcements(db, s.actor, id, base, q.duzenle) : await Templates(db, s.actor, id, q.sablon)}
    </div>
  );
}

async function Announcements(db: Awaited<ReturnType<typeof getDb>>, actor: Awaited<ReturnType<typeof requireUser>>["actor"], id: string, base: string, editId?: string) {
  const list = await orNotFound(listAnnouncementsAdmin(db, actor, id));
  const edit = editId ? await orNotFound(getAnnouncementForEdit(db, actor, editId)) : null;
  const locked = !!edit?.emailedAt;
  return (
    <>
      <HudCard title={edit ? "Duyuruyu düzenle" : "Yeni duyuru"} active={!edit}>
        {locked ? (
          <p>Bu duyurunun e-postası {fmt(edit!.emailedAt)} tarihinde gönderildi; değiştirilemez. Düzeltme için yeni duyuru yaz. <Link href={base}>Yeni duyuru</Link></p>
        ) : (
          <ActionForm key={edit?.id ?? "new"} action={saveAnnouncementAction} hidden={{ eventId: id, id: edit?.id ?? "" }}>
            <Field name="title" label="Başlık" maxLength={120} defaultValue={edit?.title} />
            <TextAreaField name="body" label="Metin" maxLength={4000} defaultValue={edit?.body} help="Düz metin; e-postada da aynen gider." />
            <AudienceChecks options={AUD} initial={edit?.audience ?? []} />
            <div className="form form--row">
              <CheckField name="isPublic" label="Vitrinde (açılış sayfası) de göster" required={false} defaultValue={edit ? (edit.isPublic ? "on" : "") : ""} />
              <CheckField name="sendEmail" label="E-posta da gönder" required={false} defaultValue={edit?.sendEmail ? "on" : ""} help="Yayın anında bir kez gönderilir." />
            </div>
            <DateTimeField name="publishedAt" label="Yayın zamanı" initial={edit?.publishedAt?.toISOString() ?? null} help="Boşsa taslak kalır. İleri bir zaman verirsen o an yayınlanır." />
            <div className="form__actions">
              <SubmitButton name="intent" value="save" variant="secondary" pendingText="Kaydediliyor…">{edit ? "Kaydet" : "Kaydet / planla"}</SubmitButton>
              <SubmitButton name="intent" value="now" pendingText="Yayınlanıyor…">Şimdi yayınla</SubmitButton>
              {edit && <Link className="pixel-btn pixel-btn--secondary" href={base}>Vazgeç</Link>}
            </div>
          </ActionForm>
        )}
      </HudCard>

      <HudCard title="Duyurular" badge={<span className="badge badge--cyan">{list.length}</span>}>
        {list.length === 0 ? (
          <div className="checkin"><Dino pose="look" size={112} label="Etrafa bakan Dino" /><p>Henüz duyuru yok. İlkini yukarıdan yaz.</p></div>
        ) : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Duyurular">
            <table className="table">
              <thead><tr><th scope="col">Duyuru</th><th scope="col">Durum</th><th scope="col">Hedef</th><th scope="col">Okunma</th><th scope="col"><span className="sr-only">İşlem</span></th></tr></thead>
              <tbody>
                {list.map((a) => (
                  <tr key={a.id} aria-current={a.id === editId ? "true" : undefined}>
                    <td><strong>{a.title}</strong><br /><small className="field__help">{a.isPublic ? "Vitrinde · " : ""}{a.sendEmail ? (a.emailedAt ? "E-posta gitti" : "E-posta bekliyor") : "Yalnız uygulama içi"}</small></td>
                    <td><span className={`badge ${STATE[a.state][1]}`}>{STATE[a.state][0]}</span><br /><small className="field__help">{fmt(a.publishedAt)}</small></td>
                    <td>{a.audience.length ? a.audience.map((r) => ROLE_LABEL[r] ?? r).join(", ") : "Herkes"}</td>
                    <td>{a.state === "published" ? `${a.reads}/${a.recipients} okudu` : `${a.recipients} alıcı`}</td>
                    <td className="row-actions">
                      <Link className="pixel-btn pixel-btn--secondary" href={`${base}?duzenle=${a.id}`}>{a.emailedAt ? "Görüntüle" : "Düzenle"}</Link>
                      {!a.emailedAt && (
                        <ActionForm action={deleteAnnouncementAction} hidden={{ eventId: id, id: a.id }} className="inline-form">
                          <SubmitButton variant="danger" pendingText="Siliniyor…">Sil</SubmitButton>
                        </ActionForm>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </HudCard>
    </>
  );
}

async function Templates(db: Awaited<ReturnType<typeof getDb>>, actor: Awaited<ReturnType<typeof requireUser>>["actor"], id: string, key?: string) {
  const list = await orNotFound(listTemplates(db, actor, id));
  const t = list.find((x) => x.key === key) ?? list[0]!;
  const base = `/yonetim/etkinlikler/${id}/duyurular?sekme=sablonlar`;
  return (
    <div className="tpl-layout">
      <nav aria-label="Şablonlar" className="tpl-list">
        <ul>
          {list.map((x) => (
            <li key={x.key}>
              <Link href={`${base}&sablon=${x.key}`} aria-current={x.key === t.key ? "page" : undefined} className="tpl-list__item">
                {x.label} {x.custom && <span className="badge badge--neon">ÖZEL</span>}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <HudCard title={t.label} badge={<span className={`badge ${t.custom ? "badge--neon" : "badge--muted"}`}>{t.custom ? "ÖZEL" : "VARSAYILAN"}</span>}>
        <p className="field__help">{t.help}{t.updatedAt && ` Son değişiklik: ${fmt(t.updatedAt)}.`}</p>
        <ActionForm key={t.key} action={saveTemplateAction} hidden={{ eventId: id, key: t.key }}>
          <TemplateEditor templateKey={t.key} subject={t.subject} body={t.body} fields={t.fields} required={t.required} sample={t.sample} />
          <SubmitButton pendingText="Kaydediliyor…">Şablonu kaydet</SubmitButton>
        </ActionForm>
        {t.custom && (
          <ActionForm action={resetTemplateAction} hidden={{ eventId: id, key: t.key }} className="inline-form">
            <SubmitButton variant="secondary" pendingText="Dönülüyor…">Varsayılana dön</SubmitButton>
          </ActionForm>
        )}
      </HudCard>
    </div>
  );
}
