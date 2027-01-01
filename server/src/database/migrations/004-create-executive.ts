import { DataTypes, QueryInterface, literal } from "sequelize";

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable("executive_appointments", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal("gen_random_uuid()") },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "RESTRICT" },
    participant_id: { type: DataTypes.UUID, allowNull: false },
    position_code: { type: DataTypes.STRING(40), allowNull: false },
    position_title: { type: DataTypes.STRING(120), allowNull: false },
    start_date: { type: DataTypes.DATEONLY, allowNull: false },
    end_date: { type: DataTypes.DATEONLY, allowNull: true },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "ACTIVE" },
    appointed_by: { type: DataTypes.UUID, allowNull: false, references: { model: "users", key: "id" }, onDelete: "RESTRICT" },
    ended_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") }
  });
  await queryInterface.addConstraint("executive_appointments", {
    fields: ["organization_id", "participant_id"], type: "foreign key",
    name: "fk_executive_participant_same_org",
    references: { table: "organization_participants", field: ["organization_id", "id"] },
    onDelete: "RESTRICT"
  });
  await queryInterface.addIndex("executive_appointments", ["organization_id", "position_code"], {
    unique: true, name: "uq_executive_single_active_position",
    where: { status: "ACTIVE", position_code: { [require("sequelize").Op.ne]: "EXECUTIVE_MEMBER" } }
  });
  await queryInterface.sequelize.query(
    "CREATE UNIQUE INDEX uq_executive_active_participant ON executive_appointments (organization_id, participant_id) WHERE status = 'ACTIVE'"
  );
  await queryInterface.sequelize.query(
    "ALTER TABLE executive_appointments ADD CONSTRAINT ck_executive_position_code CHECK (position_code IN ('VICE_DIRECTOR','SECRETARY','TREASURER','EXECUTIVE_MEMBER'))"
  );
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable("executive_appointments");
}
