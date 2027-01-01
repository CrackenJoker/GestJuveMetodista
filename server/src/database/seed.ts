import { sequelize } from "../config/database";
import { registerModelAssociations } from "../models";
import { seedIdentity } from "./seeders/seed-identity";

async function main() {
  registerModelAssociations();
  try {
    await sequelize.authenticate();
    await seedIdentity();
    console.log("Roles e permissões base preparados.");
  } finally {
    await sequelize.close();
  }
}
main().catch((error) => { console.error("Falha ao executar seed:", error); process.exit(1); });
