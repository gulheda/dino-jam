import { getDb } from "./db/client";
import { deliverOutbox, devTransport, expireInvitations, type MailTransport } from "./services/admission";
import { httpGithubClient } from "./services/github";
import { autoIssueCertificates } from "./services/certificates";
import { runPendingJobs } from "./services/jobs";
import { purgeExpiredData } from "./services/operations";
import { getStore } from "./storage";
import { dispatchAnnouncements, sendReminders } from "./services/notifications";

/**
 * Üretimde SMTP adaptörü gelene kadar (FEAT-22) e-postalar kuyrukta bekler; gönderilmiş sayılmaz.
 * Geliştirmede taşıyıcı e-postayı gönderilmiş sayar, içerik /dev/posta'da görünür.
 */
function mailTransport(): MailTransport | null {
  return process.env.NODE_ENV === "production" ? null : devTransport;
}

/** Kuyrukları bir kez işletir: GitHub işleri → süresi geçen davetler → planlı duyurular → hatırlatmalar → sertifikalar → saklama süresi dolan veri → e-posta. Hata asla çağırana sızmaz. */
export async function kickJobs() {
  try {
    const db = await getDb();
    const github = await runPendingJobs(db, { github: httpGithubClient() });
    const expired = await expireInvitations(db);
    const announced = await dispatchAnnouncements(db);
    const reminders = await sendReminders(db);
    const certificates = await autoIssueCertificates(db);
    const purged = await purgeExpiredData(db, getStore());
    const transport = mailTransport();
    const mail = transport ? await deliverOutbox(db, { transport }) : null;
    return { ...github, expired, announced, reminders, certificates, purged, mail };
  } catch (err) {
    console.error("İş kuyruğu çalıştırılamadı", err instanceof Error ? err.name : "unknown");
    return null;
  }
}
