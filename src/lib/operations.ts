export type StaffTaskStatus = "todo" | "doing" | "done";

export const STAFF_TASK_STATUS_LABEL: Record<StaffTaskStatus, string> = { todo: "Yapılacak", doing: "Sürüyor", done: "Bitti" };
export const STAFF_TASK_STATUS_BADGE: Record<StaffTaskStatus, string> = { todo: "badge--muted", doing: "badge--cyan", done: "badge--neon" };
