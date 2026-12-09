import type { Status } from "@/components/ui/StatusBadge";

/** Yoklama durumu → rozet tonu + etiket. */
export const ATTENDANCE_LABEL: Record<string, [Status, string]> = {
  present: ["approved", "GELDİ"], late: ["upcoming", "GEÇ"], excused: ["done", "MAZERETLİ"], absent: ["rejected", "GELMEDİ"],
};
