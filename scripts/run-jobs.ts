// Üretimde cron ile: `npm run jobs` vakti gelmiş arka plan işlerini işletir.
import { kickJobs } from "../src/server/jobs-runner";

const r = await kickJobs();
console.log(r
  ? `GitHub: ${r.done} tamam, ${r.retried} yeniden denenecek, ${r.failed} başarısız · düşen davet: ${r.expired} · e-posta: ${r.mail ? `${r.mail.sent} gönderildi, ${r.mail.retried} yeniden denenecek, ${r.mail.failed} başarısız` : "taşıyıcı yok, kuyrukta"}`
  : "İş kuyruğu çalıştırılamadı.");
process.exit(r ? 0 : 1);
