import { currentSession } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { AppError } from "@/server/errors";
import { shortlistCsv } from "@/server/services/review";

/** Asil/yedek listesi CSV (FR-04.5). Kişisel veri içerir: yalnızca yetkili, önbelleksiz. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const noStore = { "Cache-Control": "private, no-store" };
  const s = await currentSession();
  if (!s) return Response.json({ error: "Giriş yapman gerekiyor." }, { status: 401, headers: noStore });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "Bulunamadı." }, { status: 404, headers: noStore });
  try {
    const csv = await shortlistCsv(await getDb(), s.actor, id);
    return new Response(csv, { headers: { ...noStore, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="asil-yedek-${id.slice(0, 8)}.csv"`, "X-Content-Type-Options": "nosniff" } });
  } catch (err) {
    if (err instanceof AppError) return Response.json({ error: err.message }, { status: err.status, headers: noStore });
    throw err;
  }
}
