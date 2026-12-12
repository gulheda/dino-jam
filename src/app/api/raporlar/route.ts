import { currentSession } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { AppError } from "@/server/errors";
import { isReportFormat, reportResponse } from "@/server/files/report-response";
import { crossYearReport, crossYearTables } from "@/server/services/reports";

/** SCR-20 yıllar arası rapor: ?format=csv|xlsx|pdf. Yalnızca yönetilen etkinlikler. */
export async function GET(req: Request) {
  const noStore = { "Cache-Control": "private, no-store" };
  const s = await currentSession();
  if (!s) return Response.json({ error: "Giriş yapman gerekiyor." }, { status: 401, headers: noStore });
  const format = new URL(req.url).searchParams.get("format");
  if (!isReportFormat(format)) return Response.json({ error: "Biçim csv, xlsx ya da pdf olmalı." }, { status: 400, headers: noStore });
  try {
    const db = await getDb(); const now = new Date();
    const list = await crossYearReport(db, s.actor, now);
    return await reportResponse(db, s.actor, { eventId: null, format, filename: "rapor-yillar-arasi", title: "Yıllar arası rapor", subtitle: "Yönetilen etkinliklerin karşılaştırması", tables: crossYearTables(list), now });
  } catch (err) {
    if (err instanceof AppError) return Response.json({ error: err.message }, { status: err.status, headers: noStore });
    throw err;
  }
}
