/** Kimlik politikası. FEAT-03 yapılandırma merkezine taşınacak. */
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_LOCK_MS = 15 * 60 * 1000;
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
export const ACTIVATION_TOKEN_TTL_MS = 72 * 60 * 60 * 1000;
export const SESSION_COOKIE = "dj_session";
