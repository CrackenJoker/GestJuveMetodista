import { z } from "zod";
export const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
  organizationSlug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/)
});
export type LoginInput = z.infer<typeof loginSchema>;
export const refreshSchema = z.object({
  refreshToken: z.string().min(32).max(512),
  organizationSlug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/)
});
export const logoutSchema = z.object({ refreshToken: z.string().min(32).max(512) });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(12).max(128)
}).refine(value => value.currentPassword !== value.newPassword, {
  message: "A nova palavra-passe deve ser diferente da temporária.", path: ["newPassword"]
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
