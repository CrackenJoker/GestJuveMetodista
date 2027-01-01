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
function signAccessToken(payload: { sub: string; organizationId: string; membershipId: string; roles: string[] }): string {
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
  const user = await User.findOne({ where: { email: input.email.toLowerCase(), status: "ACTIVE" } });
  if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) throw Object.assign(new Error("Credenciais inválidas."), { statusCode: 401, code: "INVALID_CREDENTIALS" });
  const organization = await Organization.findOne({ where: { slug: input.organizationSlug, status: "ACTIVE" } });
  if (!organization) throw Object.assign(new Error("Organização não encontrada ou inactiva."), { statusCode: 403, code: "ORGANIZATION_ACCESS_DENIED" });
  const membership = await Membership.findOne({ where: { userId: user.id, organizationId: organization.id, status: "ACTIVE" } });
  if (!membership) throw Object.assign(new Error("O utilizador não pertence a esta organização."), { statusCode: 403, code: "ORGANIZATION_ACCESS_DENIED" });
  const roles = await getActiveRoles(membership.id, organization.id);
  await user.update({ lastLoginAt: new Date() });
  const accessToken = signAccessToken({ sub: user.id, organizationId: organization.id, membershipId: membership.id, roles });
  return { accessToken, refreshToken: await issueRefreshToken(user.id), user: { id: user.id, fullName: user.fullName, email: user.email }, organization: { id: organization.id, name: organization.name, slug: organization.slug }, roles };
}
export async function refresh(rawToken: string, organizationSlug: string) {
  const stored = await RefreshToken.findOne({ where: { tokenHash: hashToken(rawToken) } });
  if (!stored) throw Object.assign(new Error("Refresh token inválido."), { statusCode: 401, code: "INVALID_REFRESH_TOKEN" });
  if (stored.revokedAt) {
    await RefreshToken.update({ revokedAt: new Date() }, { where: { userId: stored.userId, revokedAt: null } });
    throw Object.assign(new Error("Sessão revogada. Inicie sessão novamente."), { statusCode: 401, code: "REFRESH_TOKEN_REUSE" });
  }
  if (stored.expiresAt.getTime() <= Date.now()) {
    await stored.update({ revokedAt: new Date() });
    throw Object.assign(new Error("Sessão expirada."), { statusCode: 401, code: "REFRESH_TOKEN_EXPIRED" });
  }
  const user = await User.findOne({ where: { id: stored.userId, status: "ACTIVE" } });
  const organization = await Organization.findOne({ where: { slug: organizationSlug, status: "ACTIVE" } });
  if (!user || !organization) throw Object.assign(new Error("Conta ou organização indisponível."), { statusCode: 401, code: "SESSION_UNAVAILABLE" });
  const membership = await Membership.findOne({ where: { userId: user.id, organizationId: organization.id, status: "ACTIVE" } });
  if (!membership) throw Object.assign(new Error("Acesso à organização revogado."), { statusCode: 403, code: "ORGANIZATION_ACCESS_DENIED" });
  const roles = await getActiveRoles(membership.id, organization.id);
  const newRaw = randomUUID() + "." + randomUUID();
  const replacementId = randomUUID();
  const transaction = await RefreshToken.sequelize!.transaction();
  try {
    await stored.update({ revokedAt: new Date(), replacedByTokenId: replacementId }, { transaction });
    await RefreshToken.create({ id: replacementId, userId: user.id, tokenHash: hashToken(newRaw), expiresAt: new Date(Date.now() + REFRESH_TTL_MS), revokedAt: null, replacedByTokenId: null }, { transaction });
    await transaction.commit();
  } catch (error) { await transaction.rollback(); throw error; }
  return { accessToken: signAccessToken({ sub: user.id, organizationId: organization.id, membershipId: membership.id, roles }), refreshToken: newRaw, roles };
}
export async function logout(rawToken: string): Promise<void> {
  await RefreshToken.update({ revokedAt: new Date() }, { where: { tokenHash: hashToken(rawToken), revokedAt: { [Op.is]: null } } });
}
export function verifyAccessToken(token: string) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: "gestjuvemetodista-api", audience: "gestjuvemetodista-client" }) as jwt.JwtPayload & { sub: string; organizationId: string; membershipId: string; roles: string[] };
}
