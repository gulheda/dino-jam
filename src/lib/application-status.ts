import type { Status } from "@/components/ui/StatusBadge";

/** Başvuru durumu → rozet tonu + etiket (SCR-06, 22, 23). */
export const APP_STATUS: Record<string, [Status, string]> = {
  submitted: ["pending", "BEKLİYOR"], under_review: ["upcoming", "İNCELENİYOR"], accepted: ["approved", "KABUL"],
  waitlisted: ["upcoming", "YEDEK"], rejected: ["rejected", "RET"], confirmed: ["done", "ONAYLADI"], declined: ["locked", "VAZGEÇTİ"],
};
