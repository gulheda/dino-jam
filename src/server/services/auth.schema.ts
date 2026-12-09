import { z } from "zod";
import { roleEnum } from "../db/schema";

export const passwordPolicy = z.string()
  .min(10, "Şifre en az 10 karakter olmalı.")
  .max(128, "Şifre en fazla 128 karakter olabilir.")
  .regex(/[A-Za-zÇĞİÖŞÜçğıöşü]/, "Şifrede en az bir harf olmalı.")
  .regex(/\d/, "Şifrede en az bir rakam olmalı.");

export const emailInput = z.string().trim().toLowerCase().email("Geçerli bir e-posta adresi gir.");

export const loginInput = z.object({ email: emailInput, password: z.string().min(1, "Şifreni gir.").max(256) });

export const newPasswordInput = z.object({ password: passwordPolicy, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Şifreler eşleşmiyor.", path: ["confirm"] });

export const changePasswordInput = z.object({ current: z.string().min(1, "Mevcut şifreni gir."), password: passwordPolicy, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Şifreler eşleşmiyor.", path: ["confirm"] });

export const resetRequestInput = z.object({ email: emailInput });

const role = z.enum(roleEnum.enumValues);
export const switchRoleInput = z.object({ eventId: z.string().uuid().nullable(), role });
export const assignRoleInput = z.object({ userId: z.string().uuid(), eventId: z.string().uuid().nullable(), role });

export type LoginInput = z.input<typeof loginInput>;
export type NewPasswordInput = z.input<typeof newPasswordInput>;
export type ChangePasswordInput = z.input<typeof changePasswordInput>;
