import type { Actor } from "../auth/can";
import type { Db } from "../db/client";
import { auditExport, type Table } from "../services/reports";
import { toCsv, toPdf, toXlsx } from "./report-export";

export const REPORT_FORMATS = ["csv", "xlsx", "pdf"] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];
export const isReportFormat = (f: string | null): f is ReportFormat => !!f && (REPORT_FORMATS as readonly string[]).includes(f);

const TYPES: Record<ReportFormat, string> = {
  csv: "text/csv; charset=utf-8",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
};

/** Rapor indirme yanıtı: önbelleksiz, ek olarak, denetime yazılır (FR-19.1). */
export async function reportResponse(db: Db, actor: Actor, opts: { eventId: string | null; format: ReportFormat; filename: string; title: string; subtitle: string; tables: Table[]; now: Date }) {
  const { format, tables } = opts;
  const body = format === "csv" ? toCsv(tables) : format === "xlsx" ? toXlsx(tables) : toPdf(opts.title, opts.subtitle, tables, opts.now);
  await auditExport(db, actor, opts.eventId, format, tables);
  return new Response(typeof body === "string" ? body : new Blob([body as BlobPart]), {
    headers: {
      "Cache-Control": "private, no-store", "Content-Type": TYPES[format], "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `attachment; filename="${opts.filename}.${format}"`,
    },
  });
}
