import { notFound } from "next/navigation";
import { AppError, ForbiddenError, NotFoundError } from "../errors";

/** Sayfa katmanı: yetkisiz veya olmayan kaynak 404 olur (varlığı sızdırmaz). */
export async function orNotFound<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (err) {
    if (err instanceof ForbiddenError || err instanceof NotFoundError) notFound();
    if (err instanceof AppError && err.status === 404) notFound();
    throw err;
  }
}
