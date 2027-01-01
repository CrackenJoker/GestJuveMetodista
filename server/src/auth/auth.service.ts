import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createHash, randomUUID } from "node:crypto";
import { Op } from "sequelize";
import { env } from "../config/env";
import { Membership, Organization, RefreshToken, Role, User, UserRole } from "../models";
import type { LoginInput } from "./auth.schemas";

const ACCESS_TTL = "15m";
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

type AuthIdentity = { userId: string; organizationId: string; membershipId: string };

function signAccessToken(payload: { sub: string; organizationId: string; membershipId: string; roles: string[]; mustChangePassword?: boolean }): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: ACCESS_TTL, issuer: "gestjuvemetodista-api", audience: "gestjuvemetodista-client" });
}

async function issueRefreshToken(userId: string): Promise<string> {
  const raw = randomUUID() + "." + randomUUID();
  await RefreshToken.create({ id: randomUUID(), userId, tokenHash: hashToken(raw), expiresAt: new Date(Date.now() + REFRESH_TTL_MS), revokedAt: null, replacedByTokenId: null });
  return raw;
}

async function getActiveRoles(membershipId: string, organizationId: string): Promise<string[]> {
  const rows = await UserRole.findAll({ where: { membershipId, organizationId, isActive: true }, include: [{ model: Role, as: "role", attributes: ["code"] }] });
  return rows.map((row) => (row.get("role") as Role | undefined)?.code).filter((code): code is string => Boolean(code));
}

export async function login(input: LoginInput) {
  const user = await User.findOne({ where: { email: { [Op.iLike]: input.email.trim() }, status: "ACTIVE" } });
  if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) throw Object.assign(new Error("Credenciais inválidas."), { statusCode: 401, code: "INVALID_CREDENTIALS" });
  const organization = await Organization.findOne({ where: { slug: input.organizationSlug, status: "ACTIVE" } });
  if (!organization) throw Object.assign(new Error("Organização não encontrada ou inactiva."), { statusCode: 403, code: "ORGANIZATION_ACCESS_DENIED" });
  const membership = await Membership.findOne({ where: { userId: user.id, organizationId: organization.id, status: "ACTIVE" } });
  if (!membership) throw Object.assign(new Error("O utilizador não pertence a esta organização."), { statusCode: 403, code: "ORGANIZATION_ACCESS_DENIED" });
  const roles = await getActiveRoles(membership.id, organization.id);
  await user.update({ lastLoginAt: new Date() });
  const mustChangePassword = user.mustChangePassword;
  const accessToken = signAccessToken({ sub: user.id, organizationId: organization.id, membershipId: membership.id, roles, mustChangePassword });
  return { accessToken, refreshToken: mustChangePassword ? null : await issueRefreshToken(user.id), mustChangePassword, user: { id: user.id, fullName: user.fullName, email: user.email }, organization: { id: organization.id, name: organization.name, slug: organization.slug }, roles };
}


export async function changePassword(identity: AuthIdentity, input: import("./auth.schemas").ChangePasswordInput) {
  const user = await User.findOne({ where: { id: identity.userId, status: "ACTIVE" } });
  if (!user || !(await bcrypt.compare(input.currentPassword, user.passwordHash))) {
    throw Object.assign(new Error("A palavra-passe temporária está incorrecta."), { statusCode: 400, code: "CURRENT_PASSWORD_INVALID" });
  }
  if (!user.mustChangePassword) {
    throw Object.assign(new Error("Esta conta não exige alteração de palavra-passe."), { statusCode: 409, code: "PASSWORD_CHANGE_NOT_REQUIRED" });
  }
  const membership = await Membership.findOne({ where: { id: identity.membershipId, userId: user.id, organizationId: identity.organizationId, status: "ACTIVE" } });
  const organization = await Organization.findOne({ where: { id: identity.organizationId, status: "ACTIVE" } });
  if (!membership || !organization) {
    throw Object.assign(new Error("O acesso à organização não está activo."), { statusCode: 403, code: "ORGANIZATION_ACCESS_DENIED" });
  }
  await user.update({ passwordHash: await bcrypt.hash(input.newPassword, 12), mustChangePassword: false });
  // Uma alteração de palavra-passe invalida refresh tokens de sessões anteriores.
  await RefreshToken.update({ revokedAt: new Date() }, { where: { userId: user.id, revokedAt: { [Op.is]: null } } });
  const roles = await getActiveRoles(membership.id, organization.id);
  return {
    accessToken: signAccessToken({ sub: user.id, organizationId: organization.id, membershipId: membership.id, roles }),
    refreshToken: await issueRefreshToken(user.id),
    mustChangePassword: false,
    user: { id: user.id, fullName: user.fullName, email: user.email },
    organization: { id: organization.id, name: organization.name, slug: organization.slug }
  };
}

export async function getCurrentSession(identity: AuthIdentity) {
  const [user, organization, membership] = await Promise.all([
    User.findOne({ where: { id: identity.userId, status: "ACTIVE" }, attributes: ["id", "fullName", "email"] }),
    Organization.findOne({ where: { id: identity.organizationId, status: "ACTIVE" }, attributes: ["id", "name", "slug", "timezone"] }),
    Membership.findOne({ where: { id: identity.membershipId, userId: identity.userId, organizationId: identity.organizationId, status: "ACTIVE" } })
  ]);
  if (!user || !organization || !membership) {
    throw Object.assign(new Error("A sessão ou o acesso à organização já não está activo."), { statusCode: 401, code: "SESSION_UNAVAILABLE" });
  }
  const roles = await getActiveRoles(membership.id, organization.id);
  return {
    user: { id: user.id, fullName: user.fullName, email: user.email },
    organization: { id: organization.id, name: organization.name, slug: organization.slug, timezone: organization.timezone },
    roles
  };
}

export async function refresh(rawToken: string, organizationSlug: string) {
  const outcome = await RefreshToken.sequelize!.transaction(async (transaction) => {
    const stored = await RefreshToken.findOne({ where: { tokenHash: hashToken(rawToken) }, transaction, lock: transaction.LOCK.UPDATE });
    if (!stored) return { error: "INVALID_REFRESH_TOKEN" as const };
    if (stored.revokedAt) {
      await RefreshToken.update({ revokedAt: new Date() }, { where: { userId: stored.userId, revokedAt: { [Op.is]: null } }, transaction });
      return { error: "REFRESH_TOKEN_REUSE" as const };
    }
    if (stored.expiresAt.getTime() <= Date.now()) {
      await stored.update({ revokedAt: new Date() }, { transaction });
      return { error: "REFRESH_TOKEN_EXPIRED" as const };
    }
    const user = await User.findOne({ where: { id: stored.userId, status: "ACTIVE" }, transaction });
    const organization = await Organization.findOne({ where: { slug: organizationSlug, status: "ACTIVE" }, transaction });
    if (!user || !organization) return { error: "SESSION_UNAVAILABLE" as const };
    const membership = await Membership.findOne({ where: { userId: user.id, organizationId: organization.id, status: "ACTIVE" }, transaction });
    if (!membership) return { error: "ORGANIZATION_ACCESS_DENIED" as const };
    const roles = await getActiveRoles(membership.id, organization.id);
    const newRaw = randomUUID() + "." + randomUUID();
    const replacementId = randomUUID();
    await stored.update({ revokedAt: new Date(), replacedByTokenId: replacementId }, { transaction });
    await RefreshToken.create({
      id: replacementId, userId: user.id, tokenHash: hashToken(newRaw),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS), revokedAt: null, replacedByTokenId: null
    }, { transaction });
    return {
      accessToken: signAccessToken({ sub: user.id, organizationId: organization.id, membershipId: membership.id, roles }),
      refreshToken: newRaw,
      roles
    };
  });

  if ("error" in outcome) {
    const errorDetails: Record<string, { statusCode: number; message: string }> = {
      INVALID_REFRESH_TOKEN: { statusCode: 401, message: "Refresh token inválido." },
      REFRESH_TOKEN_REUSE: { statusCode: 401, message: "Sessão revogada. Inicie sessão novamente." },
      REFRESH_TOKEN_EXPIRED: { statusCode: 401, message: "Sessão expirada." },
      SESSION_UNAVAILABLE: { statusCode: 401, message: "Conta ou organização indisponível." },
      ORGANIZATION_ACCESS_DENIED: { statusCode: 403, message: "Acesso à organização revogado." }
    };
    const errorCode = outcome.error ?? "SESSION_UNAVAILABLE";
    const details = errorDetails[errorCode] ?? { statusCode: 401, message: "Não foi possível renovar a sessão." };
    throw Object.assign(new Error(details.message), { statusCode: details.statusCode, code: errorCode });
  }
  return outcome;
}

export async function logout(rawToken: string): Promise<void> {
  await RefreshToken.update({ revokedAt: new Date() }, { where: { tokenHash: hashToken(rawToken), revokedAt: { [Op.is]: null } } });
}

export function verifyAccessToken(token: string) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: "gestjuvemetodista-api", audience: "gestjuvemetodista-client" }) as jwt.JwtPayload & { sub: string; organizationId: string; membershipId: string; roles: string[] };
}
