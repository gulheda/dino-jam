import { currentSession } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { AppError } from "@/server/errors";
import { readMaterial } from "@/server/services/training";
import { getStore } from "@/server/storage";

/** Eğitim materyali indirme (ADR-0005): oturum + yetki kontrolü; her zaman ek olarak iner. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const noStore = { "Cache-Control": "private, no-store" };
  const s = await currentSession();
  if (!s) return Response.json({ error: "Giriş yapman gerekiyor." }, { status: 401, headers: noStore });
  try {
    const { id } = await params;
    const file = await readMaterial(await getDb(), s.actor, id, getStore());
    return new Response(Buffer.from(file.bytes), {
      headers: {
        ...noStore,
        "Content-Type": file.contentType,
        "Content-Length": String(file.bytes.byteLength),
        "Content-Disposition": `attachment; filename="materyal.${file.filename.split(".").pop()}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
        "Content-Security-Policy": "sandbox; default-src 'none'",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof AppError) return Response.json({ error: err.message }, { status: err.status, headers: noStore });
    throw err;
  }
}
