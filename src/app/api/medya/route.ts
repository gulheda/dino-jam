import { currentSession } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { AppError } from "@/server/errors";
import { liveWall, wallEvent } from "@/server/services/media";

/** Canlı duvar akışı: yalnızca onaylı içerik; kişi bilgisi yok. ?etkinlik=slug */
export async function GET(req: Request) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const slug = new URL(req.url).searchParams.get("etkinlik");
    const s = await currentSession();
    const db = await getDb();
    const ev = await wallEvent(db, s?.actor ?? null, slug);
    return Response.json({ event: { slug: ev.slug, name: ev.name }, items: await liveWall(db, ev.id) }, { headers });
  } catch (err) {
    if (err instanceof AppError) return Response.json({ error: err.message }, { status: err.status, headers });
    throw err;
  }
}
