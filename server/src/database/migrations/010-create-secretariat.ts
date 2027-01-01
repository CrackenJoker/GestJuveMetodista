import { DataTypes, QueryInterface, literal } from "sequelize";

export async function up(q: QueryInterface): Promise<void> {
  await q.addColumn("organization_participants", "birth_date", { type: DataTypes.DATEONLY, allowNull: true });
  await q.addColumn("organization_participants", "gender", { type: DataTypes.STRING(20), allowNull: true });
  await q.addColumn("organization_participants", "address", { type: DataTypes.STRING(240), allowNull: true });
  await q.addColumn("organization_participants", "locality", { type: DataTypes.STRING(120), allowNull: true });
  await q.addColumn("organization_participants", "membership_category", { type: DataTypes.STRING(30), allowNull: false, defaultValue: "EFFECTIVE" });
  await q.addColumn("organization_participants", "membership_state", { type: DataTypes.STRING(30), allowNull: false, defaultValue: "ACTIVE" });
  await q.addColumn("organization_participants", "education_level", { type: DataTypes.STRING(80), allowNull: true });
  await q.addColumn("organization_participants", "school_class", { type: DataTypes.STRING(100), allowNull: true });
  await q.addColumn("organization_participants", "employment_status", { type: DataTypes.STRING(30), allowNull: true });
  await q.addColumn("organization_participants", "profession", { type: DataTypes.STRING(120), allowNull: true });
  await q.addColumn("organization_participants", "membership_number", { type: DataTypes.STRING(40), allowNull: true });
  await q.addColumn("organization_participants", "notes", { type: DataTypes.TEXT, allowNull: true });
  await q.addIndex("organization_participants", ["organization_id", "membership_number"], { unique: true, name: "uq_participant_org_membership_number", where: { membership_number: { [require("sequelize").Op.ne]: null } } });

  await q.createTable("secretariat_minutes", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal("gen_random_uuid()") },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "RESTRICT" },
    title: { type: DataTypes.STRING(180), allowNull: false },
    meeting_type: { type: DataTypes.STRING(40), allowNull: false, defaultValue: "EXECUTIVE" },
    meeting_date: { type: DataTypes.DATEONLY, allowNull: false },
    location: { type: DataTypes.STRING(180), allowNull: true },
    participants: { type: DataTypes.TEXT, allowNull: true },
    agenda: { type: DataTypes.TEXT, allowNull: true },
    deliberations: { type: DataTypes.TEXT, allowNull: false },
    decisions: { type: DataTypes.TEXT, allowNull: true },
    secretary_name: { type: DataTypes.STRING(160), allowNull: true },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "DRAFT" },
    created_by: { type: DataTypes.UUID, allowNull: false, references: { model: "users", key: "id" }, onDelete: "RESTRICT" },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") }
  });
  await q.addIndex("secretariat_minutes", ["organization_id", "meeting_date"], { name: "ix_secretariat_minutes_org_date" });
  await q.createTable("secretariat_audit_logs", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal("gen_random_uuid()") },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "RESTRICT" },
    participant_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organization_participants", key: "id" }, onDelete: "RESTRICT" },
    actor_user_id: { type: DataTypes.UUID, allowNull: false, references: { model: "users", key: "id" }, onDelete: "RESTRICT" },
    action: { type: DataTypes.STRING(20), allowNull: false },
    changed_fields: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") }
  });
  await q.addIndex("secretariat_audit_logs", ["organization_id", "participant_id", "created_at"], { name: "ix_secretariat_audit_member" });
}
export async function down(q: QueryInterface): Promise<void> {
  await q.dropTable("secretariat_audit_logs");
  await q.dropTable("secretariat_minutes");
  await q.removeIndex("organization_participants", "uq_participant_org_membership_number");
  for (const c of ["notes","membership_number","profession","employment_status","school_class","education_level","membership_state","membership_category","locality","address","gender","birth_date"]) await q.removeColumn("organization_participants", c);
}