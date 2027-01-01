import { DataTypes, QueryInterface, literal } from "sequelize";

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable("committees", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal("gen_random_uuid()") },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "RESTRICT" },
    name: { type: DataTypes.STRING(140), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "ACTIVE" },
    created_by: { type: DataTypes.UUID, allowNull: false, references: { model: "users", key: "id" }, onDelete: "RESTRICT" },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") }
  });
  await queryInterface.addConstraint("committees", { fields: ["organization_id", "id"], type: "unique", name: "uq_committee_organization_id" });
  await queryInterface.addIndex("committees", ["organization_id", "name"], { unique: true, name: "uq_committee_org_name" });
  await queryInterface.addConstraint("organization_participants", { fields: ["organization_id", "id"], type: "unique", name: "uq_participant_organization_id" });
  await queryInterface.createTable("committee_members", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal("gen_random_uuid()") },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "RESTRICT" },
    committee_id: { type: DataTypes.UUID, allowNull: false },
    participant_id: { type: DataTypes.UUID, allowNull: false },
    function_title: { type: DataTypes.STRING(100), allowNull: true },
    is_leader: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "ACTIVE" },
    joined_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") },
    left_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") }
  });
  await queryInterface.sequelize.query(
    'ALTER TABLE committee_members ADD CONSTRAINT fk_committee_member_committee_same_org FOREIGN KEY (organization_id, committee_id) REFERENCES committees (organization_id, id) ON DELETE RESTRICT'
  );
  await queryInterface.sequelize.query(
    'ALTER TABLE committee_members ADD CONSTRAINT fk_committee_member_participant_same_org FOREIGN KEY (organization_id, participant_id) REFERENCES organization_participants (organization_id, id) ON DELETE RESTRICT'
  );
  await queryInterface.addConstraint("committee_members", {
    fields: ["committee_id", "participant_id"], type: "unique", name: "uq_committee_participant"
  });
  await queryInterface.sequelize.query(
    'CREATE UNIQUE INDEX uq_committee_one_active_leader ON committee_members (committee_id) WHERE is_leader = TRUE AND status = \'ACTIVE\''
  );
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable("committee_members");
  await queryInterface.dropTable("committees");
}
