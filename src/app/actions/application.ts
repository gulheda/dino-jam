"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { kickJobs } from "@/server/jobs-runner";
import { getDb } from "@/server/db/client";
import { MAX_PDF_BYTES } from "@/server/files/pdf";
import { submitApplication, updateApplication } from "@/server/services/application";
import { toFormState, str, type FormState } from "./form-state";

const TEXT_FIELDS = ["eventId", "studentNo", "fullName", "email", "phone", "faculty", "department", "classYear", "gpa", "category",
  "githubUrl", "portfolioUrl", "experience", "technologies", "motivation"] as const;
const EDIT_FIELDS = ["fullName", "phone", "faculty", "department", "classYear", "gpa", "category", "githubUrl", "portfolioUrl", "experience", "technologies", "motivation"] as const;
const TOO_BIG: FormState = { error: "Formda düzeltilmesi gereken alanlar var.", fields: { transcript: ["Transkript en fazla 10 MB olabilir."] } };

function readExtra(fd: FormData, values: Record<string, string>) {
  const extra: Record<string, string | boolean> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("extra_") && typeof v === "string") { extra[k.slice(6)] = v === "on" ? true : v; values[k] = v; }
  }
  return extra;
}

/** Transkript: büyük dosyayı belleğe almadan önce kes; asıl kontrol servis katmanında. */
async function readTranscript(fd: FormData): Promise<{ tooBig: true } | { transcript?: { name: string; bytes: Uint8Array } }> {
  const file = fd.get("transcript");
  if (!(file instanceof File) || file.size === 0) return {};
  if (file.size > MAX_PDF_BYTES) return { tooBig: true };
  return { transcript: { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) } };
}

export async function submitApplicationAction(_: FormState, fd: FormData): Promise<FormState> {
  const values: Record<string, string> = {};
  for (const k of TEXT_FIELDS) values[k] = str(fd, k);
  const extra = readExtra(fd, values);
  if (fd.get("kvkkConsent") === "on") values.kvkkConsent = "on";
  const t = await readTranscript(fd);
  if ("tooBig" in t) return { ...TOO_BIG, values };

  let res;
  try {
    res = await submitApplication(await getDb(), {
      ...values, kvkkConsent: values.kvkkConsent === "on", extra,
    } as Parameters<typeof submitApplication>[1], { transcript: t.transcript });
  } catch (err) {
    return toFormState(err, values);
  }
  after(kickJobs); // GitHub verisi yanıttan sonra; başarısızsa kuyrukta kalır (AT-21)
  redirect(`/lobi/basvuru?k=${encodeURIComponent(res.trackingToken)}&yeni=1`);
}

/** Lobi: süre içinde başvuru güncelleme (ödev 03). Takip belirteci yetkidir. */
export async function updateApplicationAction(_: FormState, fd: FormData): Promise<FormState> {
  const k = str(fd, "k");
  const values: Record<string, string> = {};
  for (const f of EDIT_FIELDS) values[f] = str(fd, f);
  const extra = readExtra(fd, values);
  const t = await readTranscript(fd);
  if ("tooBig" in t) return { ...TOO_BIG, values };
  let res;
  try {
    res = await updateApplication(await getDb(), k, { ...values, extra } as Parameters<typeof updateApplication>[2], { transcript: t.transcript });
  } catch (err) {
    return toFormState(err, values);
  }
  after(kickJobs);
  revalidatePath("/lobi/basvuru");
  return {
    ok: res.reverify
      ? "Başvurun güncellendi. Not ortalaman ya da transkriptin değiştiği için organizatörler öğrenciliğini yeniden onaylayacak."
      : "Başvurun güncellendi.",
  };
}
