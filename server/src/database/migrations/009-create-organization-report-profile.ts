import type { QueryInterface } from "sequelize";

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(`
    CREATE TABLE organization_report_profiles (
      id UUID PRIMARY KEY,
      organization_id UUID NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
      theme TEXT,
      scripture_reference VARCHAR(180),
      vision TEXT,
      general_objective TEXT,
      specific_objectives JSONB NOT NULL DEFAULT '[]'::jsonb,
      goals JSONB NOT NULL DEFAULT '[]'::jsonb,
      geographic_distribution JSONB NOT NULL DEFAULT '[]'::jsonb,
      social_profile TEXT,
      estimated_youth_count INTEGER,
      assembly_name VARCHAR(180),
      updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT organization_report_profiles_youth_count_check CHECK (estimated_youth_count IS NULL OR estimated_youth_count >= 0)
    );
  `);
}
export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query("DROP TABLE IF EXISTS organization_report_profiles;");
}
