import { z } from "zod";

export const SKILLS = ["developer", "designer", "artist", "audio"] as const;
export const skillInput = z.enum(SKILLS, { message: "Geçerli bir jam rolü seç." });
export const reasonInput = z.string().trim().min(5, "Gerekçe en az 5 karakter olmalı.").max(500, "Gerekçe en çok 500 karakter olabilir.");
