"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { kickJobs } from "@/server/jobs-runner";
import { getDb } from "@/server/db/client";
import { MAX_PDF_BYTES } from "@/server/files/pdf";
import { submitApplication } from "@/server/services/application";
import { toFormState, str, type FormState } from "./form-state";

const TEXT_FIELDS = ["eventId", "studentNo", "fullName", "email", "phone", "faculty", "department", "classYear", "githubUrl", "motivation"] as const;

export async function submitApplicationAction(_: FormState, fd: FormData): Promise<FormState> {
  const values: Record<string, string> = {};
  for (const k of TEXT_FIELDS) values[k] = str(fd, k);
  const extra: Record<string, string | boolean> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("extra_") && typeof v === "string") { extra[k.slice(6)] = v === "on" ? true : v; values[k] = v; }
  }
  if (fd.get("kvkkConsent") === "on") values.kvkkConsent = "on";

  const file = fd.get("transcript");
  let transcript: { name: string; bytes: Uint8Array } | undefined;
  if (file instanceof File && file.size > 0) {
    // Büyük dosyayı belleğe almadan önce kes; asıl kontrol servis katmanında.
    if (file.size > MAX_PDF_BYTES) return { error: "Formda düzeltilmesi gereken alanlar var.", fields: { transcript: ["Transkript en fazla 10 MB olabilir."] }, values };
    transcript = { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
  }

  let res;
  try {
    res = await submitApplication(await getDb(), {
      ...values, classYear: values.classYear, kvkkConsent: values.kvkkConsent === "on", extra,
    } as Parameters<typeof submitApplication>[1], { transcript });
  } catch (err) {
    return toFormState(err, values);
  }
  after(kickJobs); // GitHub verisi yanıttan sonra; başarısızsa kuyrukta kalır (AT-21)
  redirect(`/lobi/basvuru?k=${encodeURIComponent(res.trackingToken)}&yeni=1`);
}
