import { currentSession } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { AppError } from "@/server/errors";
import { getJamState } from "@/server/services/jam";

/** Jam durumu (SCR-12 otomatik açılış). Tema yalnızca sunucu saati açıklama zamanını geçtiyse gelir (AT-11). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const noStore = { "Cache-Control": "no-store" };
  const { id } = await params;
  try {
    const s = await currentSession();
    const st = await getJamState(await getDb(), s?.actor ?? null, id);
    return Response.json({
      phase: st.phase, theme: st.theme, serverNow: st.serverNow.toISOString(),
      themeRevealAt: st.themeRevealAt?.toISOString() ?? null, jamStartsAt: st.jamStartsAt?.toISOString() ?? null, jamEndsAt: st.jamEndsAt?.toISOString() ?? null,
    }, { headers: noStore });
  } catch (err) {
    if (err instanceof AppError) return Response.json({ error: err.message }, { status: err.status, headers: noStore });
    throw err;
  }
}
