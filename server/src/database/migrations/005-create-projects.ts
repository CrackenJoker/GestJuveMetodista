import { DataTypes, QueryInterface, literal } from "sequelize";

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable("projects", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal("gen_random_uuid()") },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "RESTRICT" },
    name: { type: DataTypes.STRING(160), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    objectives: { type: DataTypes.TEXT, allowNull: true },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "PLANNED" },
    start_date: { type: DataTypes.DATEONLY, allowNull: true },
    end_date: { type: DataTypes.DATEONLY, allowNull: true },
    created_by: { type: DataTypes.UUID, allowNull: false, references: { model: "users", key: "id" }, onDelete: "RESTRICT" },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") }
  });
  await queryInterface.addConstraint("projects", { fields: ["organization_id", "id"], type: "unique", name: "uq_project_organization_id" });
  await queryInterface.addIndex("projects", ["organization_id", "name"], { unique: true, name: "uq_project_org_name" });

  await queryInterface.createTable("project_members", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal("gen_random_uuid()") },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "RESTRICT" },
    project_id: { type: DataTypes.UUID, allowNull: false },
    participant_id: { type: DataTypes.UUID, allowNull: false },
    assignment_role: { type: DataTypes.STRING(20), allowNull: false },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "ACTIVE" },
    joined_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") },
    left_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") }
  });
  await queryInterface.sequelize.query(
    "ALTER TABLE project_members ADD CONSTRAINT fk_project_member_project_same_org FOREIGN KEY (organization_id, project_id) REFERENCES projects (organization_id, id) ON DELETE RESTRICT"
  );
  await queryInterface.sequelize.query(
    "ALTER TABLE project_members ADD CONSTRAINT fk_project_member_participant_same_org FOREIGN KEY (organization_id, participant_id) REFERENCES organization_participants (organization_id, id) ON DELETE RESTRICT"
  );
  await queryInterface.sequelize.query(
    "CREATE UNIQUE INDEX uq_project_active_participant ON project_members (project_id, participant_id) WHERE status = 'ACTIVE'"
  );
  await queryInterface.sequelize.query(
    "CREATE UNIQUE INDEX uq_project_single_coordinator ON project_members (project_id) WHERE assignment_role = 'COORDINATOR' AND status = 'ACTIVE'"
  );
  await queryInterface.sequelize.query(
    "ALTER TABLE projects ADD CONSTRAINT ck_project_status CHECK (status IN ('PLANNED','ACTIVE','PAUSED','COMPLETED','CANCELLED'))"
  );
  await queryInterface.sequelize.query(
    "ALTER TABLE project_members ADD CONSTRAINT ck_project_member_role CHECK (assignment_role IN ('COORDINATOR','COLLABORATOR'))"
  );
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable("project_members");
  await queryInterface.dropTable("projects");
}
