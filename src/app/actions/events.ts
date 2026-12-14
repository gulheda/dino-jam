"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { ValidationError } from "@/server/errors";
import { THEME_COLOR_KEYS } from "@/lib/theme";
import {
  copyEvent, replaceFaqs, replaceFormFields, replaceStages, setEventStatus, updateEventInfo,
} from "@/server/services/event-admin";
import { SETTINGS_SCHEMA, updateEventSettings, type SettingsSection } from "@/server/services/event-settings";
import { getThemeById, publishThemeVersion } from "@/server/services/events";
import { toFormState, str, type FormState } from "./form-state";

const json = (fd: FormData) => {
  try { return JSON.parse(str(fd, "payload") || "[]") as never; } catch { throw new ValidationError("Liste verisi okunamadı."); }
};

async function run(fd: FormData, ok: string, fn: (actor: Awaited<ReturnType<typeof requireUser>>["actor"], db: Awaited<ReturnType<typeof getDb>>, eventId: string) => Promise<unknown>, values?: Record<string, string>): Promise<FormState> {
  const eventId = str(fd, "eventId");
  const s = await requireUser(`/yonetim/etkinlikler/${eventId}`);
  try {
    await fn(s.actor, await getDb(), eventId);
  } catch (err) {
    return toFormState(err, values);
  }
  revalidatePath(`/yonetim/etkinlikler/${eventId}`, "layout");
  revalidatePath("/");
  return { ok };
}

const INFO_FIELDS = ["name", "slug", "year", "tagline", "quota", "programmerQuota", "designerQuota", "location", "contactEmail", "rules", "applicationOpensAt", "applicationClosesAt", "jamStartsAt", "jamEndsAt", "themeRevealAt"] as const;

export async function updateEventInfoAction(_: FormState, fd: FormData) {
  const values = Object.fromEntries(INFO_FIELDS.map((k) => [k, str(fd, k)]));
  return run(fd, "Genel bilgiler kaydedildi.", (a, db, id) => updateEventInfo(db, a, id, values as never), values);
}

export async function setEventStatusAction(_: FormState, fd: FormData) {
  const to = str(fd, "to") as "draft" | "published" | "archived";
  const label = { draft: "Etkinlik taslağa alındı.", published: "Etkinlik yayında.", archived: "Etkinlik arşivlendi." }[to] ?? "Kaydedildi.";
  return run(fd, label, (a, db, id) => setEventStatus(db, a, id, to));
}

export async function replaceStagesAction(_: FormState, fd: FormData) {
  return run(fd, "Aşamalar kaydedildi.", (a, db, id) => replaceStages(db, a, id, json(fd)));
}
export async function replaceFaqsAction(_: FormState, fd: FormData) {
  return run(fd, "SSS kaydedildi.", (a, db, id) => replaceFaqs(db, a, id, json(fd)));
}
export async function replaceFormFieldsAction(_: FormState, fd: FormData) {
  return run(fd, "Başvuru formu alanları kaydedildi.", (a, db, id) => replaceFormFields(db, a, id, json(fd)));
}

export async function publishThemeAction(_: FormState, fd: FormData) {
  const tokens: Record<string, string> = {};
  for (const k of [...THEME_COLOR_KEYS, "font-display", "layout"]) { const v = str(fd, k); if (v) tokens[k] = v; }
  return run(fd, "Yeni tema sürümü yayında.", (a, db, id) => publishThemeVersion(db, a, id, tokens));
}

export async function republishThemeAction(_: FormState, fd: FormData) {
  return run(fd, "Eski sürüm yeni sürüm olarak yeniden yayımlandı.", async (a, db, id) => {
    const theme = await getThemeById(db, str(fd, "themeId"));
    if (!theme || theme.eventId !== id) throw new ValidationError("Tema sürümü bulunamadı.");
    await publishThemeVersion(db, a, id, theme.tokens);
  });
}

export async function updateSettingsAction(_: FormState, fd: FormData) {
  const section = str(fd, "section") as SettingsSection;
  const values: Record<string, string> = {};
  let raw: unknown;
  if (section === "review") raw = { criteria: json(fd) };
  else if (section === "jury") raw = { criteria: json(fd), tieBreak: str(fd, "tieBreak") || "criteria" };
  else {
    const schema = Object.hasOwn(SETTINGS_SCHEMA, section) ? SETTINGS_SCHEMA[section] : null;
    const shape = schema ? Object.keys(schema.shape) : [];
    const obj: Record<string, unknown> = {};
    for (const k of shape) {
      if (k === "priorityClassYears") obj[k] = fd.getAll(k).map(Number);
      else if (k === "requireSubmission" || section === "visibility") obj[k] = fd.get(k) === "on";
      else { obj[k] = str(fd, k); values[k] = str(fd, k); }
    }
    raw = obj;
  }
  return run(fd, "Ayarlar kaydedildi.", (a, db, id) => updateEventSettings(db, a, id, section, raw), values);
}

export async function copyEventAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireUser("/yonetim/etkinlikler");
  const values = { sourceId: str(fd, "sourceId"), name: str(fd, "name"), slug: str(fd, "slug"), year: str(fd, "year") };
  let id: string;
  try {
    id = (await copyEvent(await getDb(), s.actor, values.sourceId, values)).id;
  } catch (err) {
    return toFormState(err, values);
  }
  redirect(`/yonetim/etkinlikler/${id}`);
}
