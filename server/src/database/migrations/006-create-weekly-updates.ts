import { DataTypes, QueryInterface, literal } from "sequelize";

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable("weekly_updates", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal("gen_random_uuid()") },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "RESTRICT" },
    source_type: { type: DataTypes.STRING(20), allowNull: false },
    source_id: { type: DataTypes.UUID, allowNull: false },
    period_start: { type: DataTypes.DATEONLY, allowNull: false },
    period_end: { type: DataTypes.DATEONLY, allowNull: false },
    activities: { type: DataTypes.TEXT, allowNull: false },
    results: { type: DataTypes.TEXT, allowNull: false },
    difficulties: { type: DataTypes.TEXT, allowNull: true },
    next_steps: { type: DataTypes.TEXT, allowNull: true },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "DRAFT" },
    submitted_at: { type: DataTypes.DATE, allowNull: true },
    submitted_by: { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "RESTRICT" },
    reviewed_at: { type: DataTypes.DATE, allowNull: true },
    reviewed_by: { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "RESTRICT" },
    review_comment: { type: DataTypes.TEXT, allowNull: true },
    submitted_snapshot: { type: DataTypes.JSONB, allowNull: true },
    is_late: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    created_by: { type: DataTypes.UUID, allowNull: false, references: { model: "users", key: "id" }, onDelete: "RESTRICT" },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") }
  });
  await queryInterface.addConstraint("weekly_updates", {
    fields: ["organization_id", "source_type", "source_id", "period_start", "period_end"],
    type: "unique", name: "uq_weekly_update_source_period"
  });
  await queryInterface.sequelize.query("ALTER TABLE weekly_updates ADD CONSTRAINT ck_weekly_update_source_type CHECK (source_type IN ('COMMITTEE','PROJECT'))");
  await queryInterface.sequelize.query("ALTER TABLE weekly_updates ADD CONSTRAINT ck_weekly_update_status CHECK (status IN ('DRAFT','SUBMITTED','APPROVED','RETURNED'))");
  await queryInterface.sequelize.query("ALTER TABLE weekly_updates ADD CONSTRAINT ck_weekly_update_period CHECK (period_end >= period_start)");
  await queryInterface.addIndex("weekly_updates", ["organization_id", "status", "period_start"], { name: "ix_weekly_updates_review_queue" });
}
export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable("weekly_updates");
}
