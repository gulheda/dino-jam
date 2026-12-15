import { currentSession } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { AppError } from "@/server/errors";
import { fileResponse } from "@/server/files/respond";
import { readMediaFile } from "@/server/services/media";
import { getStore } from "@/server/storage";

/**
 * Medya dosyası (FR-15.1). Onaylı içerik kısa süre önbelleklenir;
 * bekleyen/gizlenen yalnızca yükleyene ve moderatöre, önbelleksiz.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const s = await currentSession();
    return fileResponse(req, await readMediaFile(await getDb(), s?.actor ?? null, id, getStore()));
  } catch (err) {
    if (err instanceof AppError) return Response.json({ error: err.message }, { status: err.status, headers: { "Cache-Control": "private, no-store" } });
    throw err;
  }
}
