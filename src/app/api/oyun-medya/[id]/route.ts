import { currentSession } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { AppError } from "@/server/errors";
import { fileResponse } from "@/server/files/respond";
import { readGameMedia } from "@/server/services/games";
import { getStore } from "@/server/storage";

/** Oyun kapağı, ekran görüntüsü, tanıtım videosu. Erişim oyun sayfasıyla aynı: yayında değilse yalnızca takım, organizatör, jüri. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const s = await currentSession();
    return fileResponse(req, await readGameMedia(await getDb(), s?.actor ?? null, id, getStore()));
  } catch (err) {
    if (err instanceof AppError) return Response.json({ error: err.message }, { status: err.status, headers: { "Cache-Control": "private, no-store" } });
    throw err;
  }
}
