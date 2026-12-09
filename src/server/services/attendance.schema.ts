import { z } from "zod";

const date = z.coerce.date({ message: "Geçerli bir tarih ve saat gir." });

export const sessionInput = z.object({
  title: z.string().trim().min(3, "Başlık en az 3 karakter olmalı.").max(120, "Başlık en fazla 120 karakter olabilir."),
  startsAt: date,
  endsAt: date,
  location: z.string().trim().max(120).optional().transform((v) => v || null),
  instructorEmail: z.string().trim().toLowerCase().max(200).optional().transform((v) => v || null)
    .pipe(z.email("Geçerli bir e-posta gir.").nullable()),
}).refine((s) => s.endsAt > s.startsAt, { message: "Bitiş başlangıçtan sonra olmalı.", path: ["endsAt"] });

export const ATTENDANCE_STATUSES = ["present", "late", "excused", "absent"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
export const markInput = z.object({
  status: z.enum(ATTENDANCE_STATUSES, { message: "Geçersiz yoklama durumu." }),
  note: z.string().trim().max(300, "Not en fazla 300 karakter olabilir.").optional().transform((v) => v || null),
});
