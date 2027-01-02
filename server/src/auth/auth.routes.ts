import { Router } from "express";
import { changePasswordSchema, loginSchema, logoutSchema, refreshSchema } from "./auth.schemas";
import * as authService from "./auth.service";
import { authenticate } from "./auth.middleware";


export const authRouter = Router();
authRouter.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  next();
});

// Limitação básica de tentativas por IP + email para dificultar força bruta.
// Para múltiplas instâncias, substituir por um armazenamento partilhado (ex.: Redis).
const loginAttempts = new Map<string, { count: number; windowStartedAt: number; blockedUntil: number }>();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_BLOCK_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 5;

function loginRateLimit(req: import("express").Request, res: import("express").Response, next: import("express").NextFunction) {
  const email = String(req.body?.email ?? "").trim().toLowerCase().slice(0, 254);
  const key = `${req.ip}:${email}`;
  const now = Date.now();

  // Limpeza oportunista para impedir crescimento ilimitado da memória.
  if (loginAttempts.size > 5000) {
    for (const [entryKey, value] of loginAttempts) {
      if (value.blockedUntil <= now && now - value.windowStartedAt > LOGIN_WINDOW_MS) loginAttempts.delete(entryKey);
    }
    while (loginAttempts.size > 10000) loginAttempts.delete(loginAttempts.keys().next().value!);
  }

  const current = loginAttempts.get(key);
  if (current?.blockedUntil && current.blockedUntil > now) {
    res.setHeader("Retry-After", String(Math.ceil((current.blockedUntil - now) / 1000)));
    res.status(429).json({ success: false, error: { code: "LOGIN_RATE_LIMITED", message: "Demasiadas tentativas. Aguarde antes de tentar novamente." } });
    return;
  }

  res.on("finish", () => {
    if (res.statusCode === 401) {
      const latest = loginAttempts.get(key);
      const validWindow = Boolean(latest && now - latest.windowStartedAt <= LOGIN_WINDOW_MS);
      const nextCount = latest && validWindow ? latest.count + 1 : 1;
      loginAttempts.set(key, {
        count: nextCount,
        windowStartedAt: latest && validWindow ? latest.windowStartedAt : now,
        blockedUntil: nextCount >= LOGIN_MAX_ATTEMPTS ? now + LOGIN_BLOCK_MS : 0
      });
    } else if (res.statusCode >= 200 && res.statusCode < 300) {
      loginAttempts.delete(key);
    }
  });
  next();
}

authRouter.post("/login", loginRateLimit, async (req, res) => {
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
    // O middleware também deriva os perfis de comissão das associações activas,
    // incluindo contas criadas antes da atribuição da função.
    return res.status(200).json({ success: true, data: { ...data, roles: req.auth!.roles } });
  } catch (error) {
    const e = error as Error & { statusCode?: number; code?: string };
    return res.status(e.statusCode ?? 500).json({ success: false, error: { code: e.code ?? "INTERNAL_ERROR", message: e.statusCode ? e.message : "Não foi possível carregar a sessão." } });
  }
});
