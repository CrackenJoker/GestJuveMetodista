import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { sequelize } from "../config/database";
import { Membership, Organization, OrganizationSettings, Role, User, UserRole, registerModelAssociations } from "../models";
import { seedIdentity } from "./seeders/seed-identity";

const rl = readline.createInterface({ input, output });
async function ask(label: string): Promise<string> { return (await rl.question(label)).trim(); }

async function main() {
  registerModelAssociations();
  try {
    await sequelize.authenticate();
    await seedIdentity();
    console.log("\nConfiguração inicial do GestJuveMetodista\n");
    const organizationName = await ask("Nome da organização: ");
    const slug = (await ask("Identificador (slug, ex.: juventude-central): ")).toLowerCase();
    const fullName = await ask("Nome completo do Director: ");
    const email = (await ask("Email do Director: ")).toLowerCase();
    const password = process.env.BOOTSTRAP_DIRECTOR_PASSWORD ?? "";
    if (!organizationName || !/^[a-z0-9-]{2,100}$/.test(slug) || !fullName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12) {
      throw new Error("Dados inválidos. Verifique o nome, slug, email e defina BOOTSTRAP_DIRECTOR_PASSWORD com pelo menos 12 caracteres.");
    }
    const existingOrg = await Organization.findOne({ where: { slug } });
    const existingUser = await User.findOne({ where: { email } });
    if (existingOrg || existingUser) throw new Error("Já existe uma organização com esse slug ou uma conta com esse email.");
    const directorRole = await Role.findOne({ where: { code: "DIRECTOR" } });
    if (!directorRole) throw new Error("Perfil DIRECTOR não foi inicializado.");
    await sequelize.transaction(async (transaction) => {
      const user = await User.create({ id: randomUUID(), fullName, email, passwordHash: await bcrypt.hash(password, 12), status: "ACTIVE", lastLoginAt: null }, { transaction });
      const organization = await Organization.create({ id: randomUUID(), name: organizationName, slug, status: "ACTIVE" }, { transaction });
      const membership = await Membership.create({ id: randomUUID(), organizationId: organization.id, userId: user.id, status: "ACTIVE", joinedAt: new Date() }, { transaction });
      await UserRole.create({ id: randomUUID(), organizationId: organization.id, membershipId: membership.id, roleId: directorRole.id, isDirector: true, isActive: true, assignedAt: new Date() }, { transaction });
      const now = new Date();
      await OrganizationSettings.create({
        id: randomUUID(),
        organizationId: organization.id,
        weekStartsOn: 1,
        weekEndsOn: 0,
        timezone: "Africa/Luanda",
        submissionDeadlineDay: null,
        submissionDeadlineTime: null,
        createdAt: now,
        updatedAt: now
      }, { transaction });
    });
    console.log("\nOrganização e Director criados com sucesso. Já pode iniciar sessão.\n");
  } finally { rl.close(); await sequelize.close(); }
}
main().catch((error) => { console.error("Falha no bootstrap:", error); process.exitCode = 1; });
