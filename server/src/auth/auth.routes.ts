import { Router } from "express";
import { changePasswordSchema, loginSchema, logoutSchema, refreshSchema } from "./auth.schemas";
import * as authService from "./auth.service";
import { authenticate } from "./auth.middleware";

export const authRouter = Router();

authRouter.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados de autenticação inválidos.", details: parsed.error.flatten() } });
  try {
    const result = await authService.login({ ...parsed.data, email: parsed.data.email.toLowerCase() });
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    const e = error as Error & { statusCode?: number; code?: string };
    return res.status(e.statusCode ?? 500).json({ success: false, error: { code: e.code ?? "INTERNAL_ERROR", message: e.statusCode ? e.message : "Não foi possível iniciar sessão." } });
  }
});

authRouter.post("/refresh", async (req, res) => {
  const parsed = refreshSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Refresh token inválido." } });
  try {
    const result = await authService.refresh(parsed.data.refreshToken, parsed.data.organizationSlug);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    const e = error as Error & { statusCode?: number; code?: string };
    return res.status(e.statusCode ?? 500).json({ success: false, error: { code: e.code ?? "INTERNAL_ERROR", message: e.statusCode ? e.message : "Não foi possível renovar a sessão." } });
  }
});

authRouter.post("/logout", async (req, res) => {
  const parsed = logoutSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Refresh token inválido." } });
  try {
    await authService.logout(parsed.data.refreshToken);
    return res.status(200).json({ success: true, data: { message: "Sessão terminada." } });
  } catch {
    return res.status(500).json({ success: false, error: { code: "LOGOUT_FAILED", message: "Não foi possível terminar a sessão." } });
  }
});


authRouter.post("/change-password", authenticate, async (req, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "A nova palavra-passe deve ter pelo menos 12 caracteres.", details: parsed.error.flatten() } });
  try {
    const result = await authService.changePassword({
      userId: req.auth!.userId,
      organizationId: req.auth!.organizationId,
      membershipId: req.auth!.membershipId
    }, parsed.data);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    const e = error as Error & { statusCode?: number; code?: string };
    return res.status(e.statusCode ?? 500).json({ success: false, error: { code: e.code ?? "PASSWORD_CHANGE_FAILED", message: e.statusCode ? e.message : "Não foi possível alterar a palavra-passe." } });
  }
});

authRouter.get("/me", authenticate, async (req, res) => {
  try {
    const data = await authService.getCurrentSession({
      userId: req.auth!.userId,
      organizationId: req.auth!.organizationId,
      membershipId: req.auth!.membershipId
    });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const e = error as Error & { statusCode?: number; code?: string };
    return res.status(e.statusCode ?? 500).json({ success: false, error: { code: e.code ?? "INTERNAL_ERROR", message: e.statusCode ? e.message : "Não foi possível carregar a sessão." } });
  }
});
