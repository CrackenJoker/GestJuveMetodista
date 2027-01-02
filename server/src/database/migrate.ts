import "dotenv/config";
import { Umzug, SequelizeStorage } from "umzug";
import { sequelize } from "../config/database";
import { up as createCoreIdentity, down as dropCoreIdentity } from "./migrations/001-create-core-identity";
import { up as createRefreshTokens, down as dropRefreshTokens } from "./migrations/002-create-refresh-tokens";
import { up as createCommittees, down as dropCommittees } from "./migrations/003-create-committees";
import { up as createExecutive, down as dropExecutive } from "./migrations/004-create-executive";
import { up as createProjects, down as dropProjects } from "./migrations/005-create-projects";
import { up as createWeeklyUpdates, down as dropWeeklyUpdates } from "./migrations/006-create-weekly-updates";
import { up as addForcedPasswordChange, down as removeForcedPasswordChange } from "./migrations/007-add-forced-password-change";
import { up as createActivityCatalog, down as dropActivityCatalog } from "./migrations/008-create-activity-catalog-and-weekly-activities";
import { up as createOrganizationReportProfile, down as dropOrganizationReportProfile } from "./migrations/009-create-organization-report-profile";
import { up as createSecretariat, down as dropSecretariat } from "./migrations/010-create-secretariat";
import { up as createFinance, down as dropFinance } from "./migrations/011-create-finance";
import { up as removeStudiesProjectsCommittee, down as restoreStudiesProjectsCommittee } from "./migrations/012-remove-studies-projects-committee";
import { up as createCommitteeOperationalRecords, down as dropCommitteeOperationalRecords } from "./migrations/013-create-committee-operational-records";

const migrator = new Umzug({
  migrations: [
    { name: "001-create-core-identity", up: async () => createCoreIdentity(sequelize.getQueryInterface()), down: async () => dropCoreIdentity(sequelize.getQueryInterface()) },
    { name: "002-create-refresh-tokens", up: async () => createRefreshTokens(sequelize.getQueryInterface()), down: async () => dropRefreshTokens(sequelize.getQueryInterface()) },
    { name: "003-create-committees", up: async () => createCommittees(sequelize.getQueryInterface()), down: async () => dropCommittees(sequelize.getQueryInterface()) },
    { name: "004-create-executive", up: async () => createExecutive(sequelize.getQueryInterface()), down: async () => dropExecutive(sequelize.getQueryInterface()) },
    { name: "005-create-projects", up: async () => createProjects(sequelize.getQueryInterface()), down: async () => dropProjects(sequelize.getQueryInterface()) },
    { name: "006-create-weekly-updates", up: async () => createWeeklyUpdates(sequelize.getQueryInterface()), down: async () => dropWeeklyUpdates(sequelize.getQueryInterface()) },
    { name: "007-add-forced-password-change", up: async () => addForcedPasswordChange(sequelize.getQueryInterface()), down: async () => removeForcedPasswordChange(sequelize.getQueryInterface()) },
    { name: "008-create-activity-catalog-and-weekly-activities", up: async () => createActivityCatalog(sequelize.getQueryInterface()), down: async () => dropActivityCatalog(sequelize.getQueryInterface()) },
    { name: "009-create-organization-report-profile", up: async () => createOrganizationReportProfile(sequelize.getQueryInterface()), down: async () => dropOrganizationReportProfile(sequelize.getQueryInterface()) },
    { name: "010-create-secretariat", up: async () => createSecretariat(sequelize.getQueryInterface()), down: async () => dropSecretariat(sequelize.getQueryInterface()) },
    { name: "011-create-finance", up: async () => createFinance(sequelize.getQueryInterface()), down: async () => dropFinance(sequelize.getQueryInterface()) },
    { name: "012-remove-studies-projects-committee", up: async () => removeStudiesProjectsCommittee(sequelize.getQueryInterface()), down: async () => restoreStudiesProjectsCommittee(sequelize.getQueryInterface()) },
    { name: "013-create-committee-operational-records", up: async () => createCommitteeOperationalRecords(sequelize.getQueryInterface()), down: async () => dropCommitteeOperationalRecords(sequelize.getQueryInterface()) }
  ],
  context: sequelize.getQueryInterface(),
  storage: new SequelizeStorage({ sequelize }),
  logger: console
});
migrator.runAsCLI()
  .then(async () => { await sequelize.close(); })
  .catch(async (error: unknown) => {
    console.error("Migration failed:", error);
    await sequelize.close();
    process.exitCode = 1;
  });
