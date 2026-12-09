const fmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "Europe/Istanbul" });
export const shortDate = (d: Date) => fmt.format(d);

export type StageState = "done" | "active" | "upcoming";
export function stageState(start: Date, end: Date, now: Date): StageState {
  if (now >= end) return "done";
  if (now >= start) return "active";
  return "upcoming";
}

export const ROLE_LABEL: Record<string, string> = {
  applicant: "Aday", participant: "Oyuncu", instructor: "Usta", assistant_instructor: "Yardımcı usta",
  jury: "Jüri", organizer: "Organizatör", admin: "Admin",
};
