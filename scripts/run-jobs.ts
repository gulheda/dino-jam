// Üretimde cron ile: `npm run jobs` vakti gelmiş arka plan işlerini işletir.
import { kickJobs } from "../src/server/jobs-runner";

const r = await kickJobs();
console.log(r ? `İşler: ${r.done} tamam, ${r.retried} yeniden denenecek, ${r.failed} başarısız.` : "İş kuyruğu çalıştırılamadı.");
process.exit(r ? 0 : 1);
