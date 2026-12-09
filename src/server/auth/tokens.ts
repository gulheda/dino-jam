import { createHash, randomBytes } from "node:crypto";

/** 32 bayt rastgele, URL güvenli belirteç. İstemciye yalnızca bu verilir. */
export const randomToken = () => randomBytes(32).toString("base64url");
/** Veritabanında belirteç yerine SHA-256 özeti tutulur. */
export const tokenHash = (raw: string) => createHash("sha256").update(raw).digest("hex");
