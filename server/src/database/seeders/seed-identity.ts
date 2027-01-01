import { randomUUID } from "node:crypto";
import { Op } from "sequelize";
import { sequelize } from "../../config/database";
import { Permission, Role, RolePermission } from "../../models";

const roleDefinitions = [
  ["ADMIN", "Administrador"], ["DIRECTOR", "Director"], ["VICE_DIRECTOR", "Vice-Director"], ["SECRETARY", "Secretário"],
  ["TREASURER", "Tesoureiro"], ["COMMITTEE_SECRETARY", "Secretário de Comissão"], ["COMMITTEE_COORDINATOR", "Coordenador de Comissão"],
  ["PROJECT_COORDINATOR", "Coordenador de Projecto"], ["COLLABORATOR", "Colaborador"]
] as const;

const permissionDefinitions = [
  "organization.read", "organization.manage", "members.read", "members.manage",
  "committees.read", "committees.manage", "projects.read", "projects.manage",
  "weekly_updates.create", "weekly_updates.submit", "weekly_updates.review",
  "reports.read", "reports.generate", "reports.export", "users.manage", "audit.read", "executive.read", "executive.manage", "finance.read", "finance.manage", "finance.approve", "finance.export"
] as const;

const rolePermissions: Record<(typeof roleDefinitions)[number][0], readonly string[]> = {
  ADMIN: ["organization.read", "members.read", "committees.read", "projects.read", "reports.read", "audit.read"],
  DIRECTOR: permissionDefinitions.filter(code => !["weekly_updates.create", "weekly_updates.submit"].includes(code)),
  VICE_DIRECTOR: ["executive.read", "organization.read", "members.read", "members.manage", "committees.read", "committees.manage", "projects.read", "projects.manage", "weekly_updates.review", "reports.read", "reports.generate", "users.manage", "audit.read", "finance.read"],
  SECRETARY: ["executive.read", "organization.read", "members.read", "committees.read", "projects.read", "weekly_updates.create", "weekly_updates.submit", "reports.read", "reports.generate", "reports.export"],
  TREASURER: ["executive.read", "organization.read", "members.read", "committees.read", "projects.read", "weekly_updates.create", "reports.read", "reports.export", "finance.read", "finance.manage", "finance.export"],
  COMMITTEE_SECRETARY: ["members.read", "committees.read", "projects.read", "weekly_updates.create", "weekly_updates.submit", "reports.read"],
  COMMITTEE_COORDINATOR: ["members.read", "committees.read", "projects.read", "weekly_updates.create", "weekly_updates.submit", "reports.read"],
  PROJECT_COORDINATOR: ["projects.read", "projects.manage", "weekly_updates.create", "weekly_updates.submit", "reports.read"],
  COLLABORATOR: ["projects.read", "weekly_updates.create"]
};

export async function seedIdentity(): Promise<void> {
  await sequelize.transaction(async (transaction) => {
    const roles = new Map<string, Role>();
    const permissions = new Map<string, Permission>();
    for (const [code, name] of roleDefinitions) {
      const [role] = await Role.findOrCreate({ where: { code }, defaults: { id: randomUUID(), code, name }, transaction });
      roles.set(code, role);
    }
    for (const code of permissionDefinitions) {
      const [permission] = await Permission.findOrCreate({ where: { code }, defaults: { id: randomUUID(), code, description: code.replace(".", " — ") }, transaction });
      permissions.set(code, permission);
    }
    for (const [roleCode, codes] of Object.entries(rolePermissions)) {
      const role = roles.get(roleCode);
      if (!role) throw new Error(`Perfil não encontrado: ${roleCode}`);
      const allowedPermissionIds = codes.map(code => permissions.get(code)!.id);
      await RolePermission.destroy({
        where: { roleId: role.id, permissionId: { [Op.notIn]: allowedPermissionIds } },
        transaction
      });
      for (const permissionCode of codes) {
        const permission = permissions.get(permissionCode);
        if (!permission) throw new Error(`Permissão não encontrada: ${permissionCode}`);
        await RolePermission.findOrCreate({
          where: { roleId: role.id, permissionId: permission.id },
          defaults: { id: randomUUID(), roleId: role.id, permissionId: permission.id },
          transaction
        });
      }
    }
  });
}
