import { DataTypes, QueryInterface, literal } from "sequelize";

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query('CREATE EXTENSION IF NOT EXISTS "pgcrypto"');

  await queryInterface.createTable("organizations", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal('gen_random_uuid()') },
    name: { type: DataTypes.STRING(160), allowNull: false },
    slug: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    description: { type: DataTypes.TEXT, allowNull: true },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "ACTIVE" },
    timezone: { type: DataTypes.STRING(80), allowNull: false, defaultValue: "Africa/Luanda" },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') }
  });

  await queryInterface.createTable("users", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal('gen_random_uuid()') },
    full_name: { type: DataTypes.STRING(160), allowNull: false },
    email: { type: DataTypes.STRING(254), allowNull: false, unique: true },
    password_hash: { type: DataTypes.STRING(255), allowNull: false },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "ACTIVE" },
    email_verified_at: { type: DataTypes.DATE, allowNull: true },
    last_login_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') }
  });

  await queryInterface.createTable("organization_memberships", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal('gen_random_uuid()') },
    organization_id: {
      type: DataTypes.UUID, allowNull: false,
      references: { model: "organizations", key: "id" }, onDelete: "RESTRICT"
    },
    user_id: {
      type: DataTypes.UUID, allowNull: false,
      references: { model: "users", key: "id" }, onDelete: "RESTRICT"
    },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "ACTIVE" },
    joined_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') }
  });
  await queryInterface.addConstraint("organization_memberships", {
    fields: ["organization_id", "user_id"],
    type: "unique",
    name: "uq_membership_organization_user"
  });
  await queryInterface.addConstraint("organization_memberships", {
    fields: ["organization_id", "id"],
    type: "unique",
    name: "uq_membership_organization_id"
  });

  await queryInterface.createTable("organization_participants", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal('gen_random_uuid()') },
    organization_id: {
      type: DataTypes.UUID, allowNull: false,
      references: { model: "organizations", key: "id" }, onDelete: "RESTRICT"
    },
    membership_id: { type: DataTypes.UUID, allowNull: true },
    full_name: { type: DataTypes.STRING(160), allowNull: false },
    email: { type: DataTypes.STRING(254), allowNull: true },
    phone: { type: DataTypes.STRING(40), allowNull: true },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "ACTIVE" },
    joined_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') }
  });
  await queryInterface.sequelize.query(
    'ALTER TABLE organization_participants ADD CONSTRAINT fk_participant_membership_same_org FOREIGN KEY (organization_id, membership_id) REFERENCES organization_memberships (organization_id, id) ON DELETE RESTRICT'
  );
  await queryInterface.sequelize.query(
    'CREATE UNIQUE INDEX uq_participant_membership_per_org ON organization_participants (organization_id, membership_id) WHERE membership_id IS NOT NULL'
  );

  await queryInterface.createTable("roles", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal('gen_random_uuid()') },
    code: { type: DataTypes.STRING(60), allowNull: false, unique: true },
    name: { type: DataTypes.STRING(100), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') }
  });

  await queryInterface.createTable("permissions", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal('gen_random_uuid()') },
    code: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    description: { type: DataTypes.TEXT, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') }
  });

  await queryInterface.createTable("role_permissions", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal('gen_random_uuid()') },
    role_id: {
      type: DataTypes.UUID, allowNull: false,
      references: { model: "roles", key: "id" }, onDelete: "CASCADE"
    },
    permission_id: {
      type: DataTypes.UUID, allowNull: false,
      references: { model: "permissions", key: "id" }, onDelete: "CASCADE"
    },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') }
  });
  await queryInterface.addConstraint("role_permissions", {
    fields: ["role_id", "permission_id"], type: "unique", name: "uq_role_permission"
  });

  await queryInterface.createTable("user_roles", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal('gen_random_uuid()') },
    organization_id: {
      type: DataTypes.UUID, allowNull: false,
      references: { model: "organizations", key: "id" }, onDelete: "RESTRICT"
    },
    membership_id: { type: DataTypes.UUID, allowNull: false },
    role_id: {
      type: DataTypes.UUID, allowNull: false,
      references: { model: "roles", key: "id" }, onDelete: "RESTRICT"
    },
    is_director: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    assigned_by: { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" } },
    assigned_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') },
    revoked_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') }
  });
  await queryInterface.sequelize.query(
    'ALTER TABLE user_roles ADD CONSTRAINT fk_user_role_membership_same_org FOREIGN KEY (organization_id, membership_id) REFERENCES organization_memberships (organization_id, id) ON DELETE RESTRICT'
  );
  await queryInterface.sequelize.query(
    'CREATE UNIQUE INDEX uq_one_active_director_per_org ON user_roles (organization_id) WHERE is_director = TRUE AND is_active = TRUE'
  );
  await queryInterface.addIndex("user_roles", ["membership_id", "role_id"], {
    unique: true,
    name: "uq_membership_role"
  });

  await queryInterface.createTable("organization_settings", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal('gen_random_uuid()') },
    organization_id: {
      type: DataTypes.UUID, allowNull: false, unique: true,
      references: { model: "organizations", key: "id" }, onDelete: "CASCADE"
    },
    week_starts_on: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 1 },
    week_ends_on: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
    timezone: { type: DataTypes.STRING(80), allowNull: false, defaultValue: "Africa/Luanda" },
    submission_deadline_day: { type: DataTypes.SMALLINT, allowNull: true },
    submission_deadline_time: { type: DataTypes.TIME, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') }
  });
  await queryInterface.sequelize.query(
    'ALTER TABLE organization_settings ADD CONSTRAINT ck_week_starts_on_range CHECK (week_starts_on BETWEEN 0 AND 6)'
  );
  await queryInterface.sequelize.query(
    'ALTER TABLE organization_settings ADD CONSTRAINT ck_week_ends_on_range CHECK (week_ends_on BETWEEN 0 AND 6)'
  );
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable("organization_settings");
  await queryInterface.dropTable("user_roles");
  await queryInterface.dropTable("role_permissions");
  await queryInterface.dropTable("permissions");
  await queryInterface.dropTable("roles");
  await queryInterface.dropTable("organization_participants");
  await queryInterface.dropTable("organization_memberships");
  await queryInterface.dropTable("users");
  await queryInterface.dropTable("organizations");
}
