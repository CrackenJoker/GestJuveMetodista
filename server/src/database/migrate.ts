import "dotenv/config";
import { Umzug, SequelizeStorage } from "umzug";
import { sequelize } from "../config/database";
import { up as createCoreIdentity, down as dropCoreIdentity } from "./migrations/001-create-core-identity";

const migrator = new Umzug({
  migrations: [{
    name: "001-create-core-identity",
    up: async () => createCoreIdentity(sequelize.getQueryInterface()),
    down: async () => dropCoreIdentity(sequelize.getQueryInterface())
  }],
  context: sequelize.getQueryInterface(),
  storage: new SequelizeStorage({ sequelize }),
  logger: console
});

migrator.runAsCLI()
  .then(async () => {
    await sequelize.close();
  })
  .catch(async (error: unknown) => {
    console.error("Migration failed:", error);
    await sequelize.close();
    process.exitCode = 1;
  });
