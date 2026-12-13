import { sql } from "drizzle-orm";
import { getDb } from "@/server/db/client";

/** Canlılık denetimi (yük dengeleyici, izleme). Sürüm ya da yapılandırma ayrıntısı vermez. */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const db = await getDb();
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, db: "ok" }, { headers });
  } catch {
    return Response.json({ ok: false, db: "down" }, { status: 503, headers });
  }
}
