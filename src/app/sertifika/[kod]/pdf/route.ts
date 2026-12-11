import { getDb } from "@/server/db/client";
import { AppError } from "@/server/errors";
import { requestOrigin } from "@/server/request-origin";
import { certificatePdf } from "@/server/services/certificates";
import { safeDecode } from "@/lib/certificates";

/** Sertifika PDF'i: numara taşıyıcı anahtardır. İptal edilmiş belge 410, olmayan 404 (FR-16.2). */
export async function GET(_req: Request, { params }: { params: Promise<{ kod: string }> }) {
  const noStore = { "Cache-Control": "private, no-store" };
  try {
    const { kod } = await params;
    const pdf = await certificatePdf(await getDb(), safeDecode(kod).slice(0, 60), await requestOrigin());
    return new Response(Buffer.from(pdf.bytes), {
      headers: {
        ...noStore,
        "Content-Type": "application/pdf",
        "Content-Length": String(pdf.bytes.length),
        "Content-Disposition": `attachment; filename="dino-jam-sertifika-${pdf.code}.pdf"`,
        "Content-Security-Policy": "sandbox; default-src 'none'",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch (err) {
    if (err instanceof AppError) return Response.json({ error: err.message }, { status: err.code === "conflict" ? 410 : err.status, headers: noStore });
    throw err;
  }
}
