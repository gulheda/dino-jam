/** Kullanıcıya gösterilebilen güvenli mesaj taşıyan hata sınıfları. Ayrıntı loga gider. */
export class AppError extends Error {
  constructor(message: string, readonly code: string, readonly status: number) {
    super(message);
    this.name = new.target.name;
  }
}
export class ValidationError extends AppError {
  constructor(message: string, readonly fields: Record<string, string[]> = {}) {
    super(message, "validation", 422);
  }
}
export class ForbiddenError extends AppError {
  constructor(message = "Bu işlem için yetkin yok.") { super(message, "forbidden", 403); }
}
export class NotFoundError extends AppError {
  constructor(message = "Kayıt bulunamadı.") { super(message, "not_found", 404); }
}
export class ConflictError extends AppError {
  constructor(message: string) { super(message, "conflict", 409); }
}

export class AuthError extends AppError {
  constructor(message = "E-posta veya şifre hatalı.") { super(message, "unauthorized", 401); }
}
export class LockedError extends AppError {
  constructor(message = "Çok fazla başarısız deneme. 15 dakika sonra tekrar dene.") { super(message, "locked", 429); }
}
export class InvalidTokenError extends AppError {
  constructor(message = "Bu bağlantı geçersiz, süresi dolmuş ya da daha önce kullanılmış.") { super(message, "invalid_token", 410); }
}

/** Postgres benzersizlik ihlali (23505). Drizzle hatayı cause içine sarabilir. */
export function isUniqueViolation(err: unknown): boolean {
  let e: unknown = err;
  for (let i = 0; i < 3 && e; i++) {
    if (typeof e === "object" && e !== null && (e as { code?: unknown }).code === "23505") return true;
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}
