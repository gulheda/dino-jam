import { currentSession } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { AppError } from "@/server/errors";
import { requestOrigin } from "@/server/request-origin";
import { certificatePreviewPdf } from "@/server/services/certificates";

/** Belge şablonu ön izlemesi (ödev 16): ?tur=participation|award|instructor|jury. Yalnızca etkinliği yöneten. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const noStore = { "Cache-Control": "private, no-store" };
  try {
    const { id } = await params;
    const s = await currentSession();
    if (!s) return Response.json({ error: "Giriş gerekli." }, { status: 401, headers: noStore });
    const kind = new URL(req.url).searchParams.get("tur") ?? "participation";
    const bytes = await certificatePreviewPdf(await getDb(), s.actor, id, kind, await requestOrigin());
    return new Response(Buffer.from(bytes), {
      headers: {
        ...noStore,
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="sertifika-onizleme-${kind.replace(/[^a-z]/g, "")}.pdf"`,
        "Content-Security-Policy": "sandbox; default-src 'none'",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch (err) {
    if (err instanceof AppError) return Response.json({ error: err.message }, { status: err.status, headers: noStore });
    throw err;
  }
}
