import type { Metadata } from "next";
import Link from "next/link";
import { saveInputsAction } from "@/app/actions/creative";
import { TopBar } from "@/components/TopBar";
import { ColorSlot } from "@/components/creative/ColorSlot";
import { ChestItems } from "@/components/creative/ChestItems";
import { Countdown } from "@/components/ui/Countdown";
import { Dino } from "@/components/ui/Dino";
import { ActionForm, Field, SubmitButton } from "@/components/ui/Form";
import { HudCard } from "@/components/ui/HudCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { CREATIVE_KINDS, fieldName, type CreativeKind } from "@/lib/creative";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { myInputs } from "@/server/services/creative";

export const metadata: Metadata = { title: "Yaratıcı girdiler" };
export const dynamic = "force-dynamic";

const fmt = (d: Date) => d.toLocaleString("tr-TR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Istanbul" });
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** SCR-10: kavram, renk ve cümle girdileri; son tarihten sonra kilitli sandık. */
export default async function CreativeInputsPage() {
  const s = await requireUser("/girdiler");
  const role = s.roles.find((r) => r.role === "participant" && r.eventId === s.session.activeEventId) ?? s.roles.find((r) => r.role === "participant" && r.eventId);
  const m = role?.eventId ? await myInputs(await getDb(), s.actor, role.eventId) : null;
  const hiddenNote = (k: string) => m?.hidden.includes(k) ? "Organizatör bu girdiyi gizledi; değiştirirsen yeniden incelenir." : undefined;
  const saved = m ? CREATIVE_KINDS.flatMap((kind) => range(m.counts[kind]).map((i) => ({ kind, value: m.values[fieldName(kind, i)] ?? "" }))).filter((x) => x.value) : [];
  return (
    <>
      <TopBar />
      <main id="icerik" className="apply">
        <div className="apply__inner">
          <p className="eyebrow">SCR-10 · Dünya 2-2</p>
          <h1 className="auth__title">YARATICI GİRDİLER</h1>
          {!m ? (
            <div className="checkin">
              <Dino pose="look" size={168} label="Etrafa bakan Dino" />
              <p>Yaratıcı girdiler kampa kabul edilmiş katılımcılar içindir.</p>
              <Link className="pixel-btn pixel-btn--secondary" href="/panel">Panele dön</Link>
            </div>
          ) : m.required === 0 ? (
            <div className="checkin">
              <Dino pose="look" size={168} label="Etrafa bakan Dino" />
              <p>Bu etkinlikte yaratıcı girdi istenmiyor.</p>
            </div>
          ) : m.open ? (
            <>
              <p>Yazdığın kavram, renk ve cümleler <strong>kimseye gösterilmez</strong>. Jam başlarken başka bir takımın sandığına düşer; senin takımın da başkalarınınkini açar.</p>
              <ProgressBar value={m.filled} max={m.required} label={`${m.filled}/${m.required} girdi`} />
              {m.deadline && <Countdown target={m.deadline.toISOString()} serverNow={m.serverNow.toISOString()} label={`Sandık ${fmt(m.deadline)} tarihinde kilitlenir`} />}
              <ActionForm action={saveInputsAction} hidden={{ eventId: role!.eventId! }} className="form creative-form">
                {m.counts.concept > 0 && (
                  <HudCard title="Kavramlar" badge={<span className="badge badge--cyan">{m.counts.concept}</span>}>
                    <p className="field__help">Tek kelime ya da kısa bir ifade: "yankı", "kayıp anahtar".</p>
                    {range(m.counts.concept).map((i) => <Field key={i} name={fieldName("concept", i)} label={`Kavram ${i + 1}`} required={false} maxLength={40} defaultValue={m.values[fieldName("concept", i)]} help={hiddenNote(fieldName("concept", i))} />)}
                  </HudCard>
                )}
                {m.counts.color > 0 && (
                  <HudCard title="Renkler" badge={<span className="badge badge--cyan">{m.counts.color}</span>}>
                    {range(m.counts.color).map((i) => <ColorSlot key={i} name={fieldName("color", i)} label={`Renk ${i + 1}`} initial={m.values[fieldName("color", i)]} />)}
                  </HudCard>
                )}
                {m.counts.sentence > 0 && (
                  <HudCard title="Cümle" badge={<span className="badge badge--cyan">{m.counts.sentence}</span>}>
                    <p className="field__help">Bir oyunun ilk cümlesi olabilecek bir şey yaz.</p>
                    {range(m.counts.sentence).map((i) => <Field key={i} name={fieldName("sentence", i)} label={m.counts.sentence > 1 ? `Cümle ${i + 1}` : "Cümle"} required={false} maxLength={160} defaultValue={m.values[fieldName("sentence", i)]} help={hiddenNote(fieldName("sentence", i)) ?? "10–160 karakter."} />)}
                  </HudCard>
                )}
                <SubmitButton pendingText="Sandığa konuyor…">Sandığa koy</SubmitButton>
              </ActionForm>
            </>
          ) : (
            <div className="chest-locked">
              <div className="chest" aria-hidden="true"><span className="chest__lid" /><span className="chest__body" /><span className="chest__lock" /></div>
              <h2 className="section-title">SANDIK KİLİTLENDİ</h2>
              <p>Girdi süresi doldu. {saved.length ? "Sandığa koyduğun girdiler:" : "Bu etkinlikte girdi göndermedin."}</p>
              {saved.length > 0 && <ChestItems items={saved as { kind: CreativeKind; value: string }[]} />}
              <p className="field__help">Takımının açacağı sandık <Link href="/takim">takım üssünde</Link>, tema açıklanınca görünür.</p>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
