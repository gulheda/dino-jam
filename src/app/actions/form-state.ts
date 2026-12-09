import { AppError, ValidationError } from "@/server/errors";

export type FormState = { error?: string; fields?: Record<string, string[] | undefined>; ok?: string; values?: Record<string, string> };

/** Servis hatasını forma çevirir. Beklenmeyen hata ayrıntısı istemciye gitmez. */
export function toFormState(err: unknown, values?: Record<string, string>): FormState {
  if (err instanceof ValidationError) return { error: err.message, fields: err.fields, values };
  if (err instanceof AppError) return { error: err.message, values };
  // Üretimde yalnızca hata türü loglanır (mesaj kişisel veri içerebilir); geliştirmede tamamı.
  if (process.env.NODE_ENV === "production") console.error("Beklenmeyen form hatası", err instanceof Error ? err.name : "unknown");
  else console.error("Beklenmeyen form hatası", err);
  return { error: "Bir şeyler ters gitti. Biraz sonra tekrar dene.", values };
}

export const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
