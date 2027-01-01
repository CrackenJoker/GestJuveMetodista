import { randomUUID } from "node:crypto";
import { sequelize } from "../../config/database";
import { Permission, Role } from "../../models";

const roleDefinitions = [
  ["DIRECTOR", "Director"], ["VICE_DIRECTOR", "Vice-Director"], ["SECRETARY", "Secretário"],
  ["TREASURER", "Tesoureiro"], ["COMMITTEE_SECRETARY", "Secretário de Comissão"],
  ["PROJECT_COORDINATOR", "Coordenador de Projecto"], ["COLLABORATOR", "Colaborador"]
] as const;
const permissionDefinitions = [
  "organization.read", "organization.manage", "members.read", "members.manage",
  "committees.read", "committees.manage", "projects.read", "projects.manage",
  "weekly_updates.create", "weekly_updates.submit", "weekly_updates.review",
  "reports.read", "reports.generate", "users.manage", "audit.read"
] as const;

export async function seedIdentity(): Promise<void> {
  await sequelize.transaction(async (transaction) => {
    for (const [code, name] of roleDefinitions) {
      await Role.findOrCreate({ where: { code }, defaults: { id: randomUUID(), code, name }, transaction });
    }
    for (const code of permissionDefinitions) {
      await Permission.findOrCreate({ where: { code }, defaults: { id: randomUUID(), code, description: code.replace(".", " — ") }, transaction });
    }
  });
}
