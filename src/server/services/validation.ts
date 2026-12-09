import type { z } from "zod";
import { ValidationError } from "../errors";

/** Zod ile doğrula; hatalıysa alan bazlı mesajlarla ValidationError fırlat. */
export function parse<T extends z.ZodType>(schema: T, raw: unknown, message = "Formda düzeltilmesi gereken alanlar var."): z.output<T> {
  const r = schema.safeParse(raw);
  if (!r.success) throw new ValidationError(message, r.error.flatten().fieldErrors as Record<string, string[]>);
  return r.data;
}
