import { currentSession } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { AppError } from "@/server/errors";
import { isReportFormat, reportResponse } from "@/server/files/report-response";
import { eventReport, reportTables } from "@/server/services/reports";

/** SCR-20 etkinlik raporu: ?format=csv|xlsx|pdf. Yalnızca organizatör/admin; kişisel veri yok. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const noStore = { "Cache-Control": "private, no-store" };
  const s = await currentSession();
  if (!s) return Response.json({ error: "Giriş yapman gerekiyor." }, { status: 401, headers: noStore });
  const format = new URL(req.url).searchParams.get("format");
  if (!isReportFormat(format)) return Response.json({ error: "Biçim csv, xlsx ya da pdf olmalı." }, { status: 400, headers: noStore });
  const { id } = await params;
  try {
    const db = await getDb(); const now = new Date();
    const r = await eventReport(db, s.actor, id, now);
    return await reportResponse(db, s.actor, { eventId: r.event.id, format, filename: `rapor-${r.event.slug}`, title: `${r.event.name} raporu`, subtitle: "Başvuru, devam, teslim, jüri ve bütçe özeti", tables: reportTables(r), now });
  } catch (err) {
    if (err instanceof AppError) return Response.json({ error: err.message }, { status: err.status, headers: noStore });
    throw err;
  }
}
