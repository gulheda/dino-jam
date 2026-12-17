/** Sitenin kökü: APP_ORIGIN, yoksa Render'ın verdiği dış adres (RENDER_EXTERNAL_URL). Sonda / yok. */
export function appOriginEnv(): string {
  return (process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL || "").replace(/\/$/, "");
}
