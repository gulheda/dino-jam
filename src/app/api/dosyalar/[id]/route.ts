import { currentSession } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { AppError } from "@/server/errors";
import { getTranscript } from "@/server/services/application";
import { getStore } from "@/server/storage";

/** Transkript indirme (ADR-0005, AT-06): oturum + can() kontrolünden geçmeyen dosya sunulmaz. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const noStore = { "Cache-Control": "private, no-store" };
  const s = await currentSession();
  if (!s) return Response.json({ error: "Giriş yapman gerekiyor." }, { status: 401, headers: noStore });
  try {
    const { id } = await params;
    const file = await getTranscript(await getDb(), getStore(), s.actor, id);
    return new Response(Buffer.from(file.bytes), {
      headers: {
        ...noStore,
        "Content-Type": "application/pdf",
        "Content-Length": String(file.size),
        "Content-Disposition": `attachment; filename="transkript-${id.slice(0, 8)}.pdf"`,
        "Content-Security-Policy": "sandbox; default-src 'none'",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof AppError) return Response.json({ error: err.message }, { status: err.status, headers: noStore });
    throw err;
  }
}
