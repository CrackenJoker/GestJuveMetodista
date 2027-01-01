import type { NextFunction, Request, Response } from "express";
import { verifyAccessToken } from "./auth.service";

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: string; organizationId: string; membershipId: string; roles: string[] };
    }
  }
}

export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const header = req.header("authorization");
  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Autenticação necessária." } });
    return;
  }
  try {
    const payload = verifyAccessToken(header.slice(7));
    req.auth = { userId: payload.sub, organizationId: payload.organizationId, membershipId: payload.membershipId, roles: payload.roles ?? [] };
    next();
  } catch {
    res.status(401).json({ success: false, error: { code: "INVALID_ACCESS_TOKEN", message: "Token inválido ou expirado." } });
  }
}

export function requireRole(...allowed: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth || !allowed.some((role) => req.auth!.roles.includes(role))) {
      res.status(403).json({ success: false, error: { code: "FORBIDDEN", message: "Não tem permissão para executar esta operação." } });
      return;
    }
    next();
  };
}
