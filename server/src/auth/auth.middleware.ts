import type { NextFunction, Request, Response } from "express";
import { QueryTypes } from "sequelize";
import { sequelize } from "../config/database";
import { verifyAccessToken } from "./auth.service";

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: string; organizationId: string; membershipId: string; roles: string[]; mustChangePassword?: boolean };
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
    req.auth = { userId: payload.sub, organizationId: payload.organizationId, membershipId: payload.membershipId, roles: payload.roles ?? [], mustChangePassword: payload.mustChangePassword ?? false };
    if (payload.mustChangePassword && !(req.baseUrl.endsWith("/auth") && req.path === "/change-password")) {
      res.status(403).json({ success: false, error: { code: "PASSWORD_CHANGE_REQUIRED", message: "Altere a palavra-passe temporária para continuar." } });
      return;
    }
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

export function requirePermission(permissionCode: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.auth) {
      res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Autenticação necessária." } });
      return;
    }
    try {
      const rows = await sequelize.query<{ allowed: number }>(
        `SELECT 1 AS allowed
         FROM user_roles ur
         INNER JOIN role_permissions rp ON rp.role_id = ur.role_id
         INNER JOIN permissions p ON p.id = rp.permission_id
         INNER JOIN organization_memberships m ON m.id = ur.membership_id
         WHERE ur.membership_id = :membershipId
           AND ur.organization_id = :organizationId
           AND ur.is_active = TRUE
           AND m.status = 'ACTIVE'
           AND p.code = :permissionCode
         LIMIT 1`,
        { replacements: { membershipId: req.auth.membershipId, organizationId: req.auth.organizationId, permissionCode }, type: QueryTypes.SELECT }
      );
      if (rows.length === 0) {
        res.status(403).json({ success: false, error: { code: "PERMISSION_DENIED", message: "Não tem permissão para executar esta operação." } });
        return;
      }
      next();
    } catch {
      res.status(500).json({ success: false, error: { code: "AUTHORIZATION_CHECK_FAILED", message: "Não foi possível validar as permissões." } });
    }
  };
}
