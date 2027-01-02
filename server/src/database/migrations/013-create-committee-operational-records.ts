import { QueryInterface } from "sequelize";

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(`
    CREATE TABLE committee_operational_records (
      id UUID PRIMARY KEY,
      organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      committee_id UUID NOT NULL REFERENCES committees(id) ON DELETE CASCADE,
      record_type VARCHAR(24) NOT NULL CHECK (record_type IN ('ACTIVITY','METRIC','PUBLICATION','TASK','PARTNER')),
      title VARCHAR(180) NOT NULL,
      description TEXT NULL,
      event_date DATE NULL,
      location VARCHAR(180) NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'PLANNED'
        CHECK (status IN ('PLANNED','IN_PROGRESS','COMPLETED','POSTPONED','CANCELLED','PUBLISHED','PENDING')),
      metric_key VARCHAR(60) NULL,
      metric_value NUMERIC(12,2) NULL,
      channel VARCHAR(40) NULL,
      external_url TEXT NULL,
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_by UUID NOT NULL REFERENCES users(id),
      updated_by UUID NOT NULL REFERENCES users(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT ck_committee_record_metric CHECK (
        (record_type <> 'METRIC') OR (metric_key IS NOT NULL AND metric_value IS NOT NULL AND metric_value >= 0)
      )
    );
    CREATE INDEX idx_committee_ops_org_committee_date
      ON committee_operational_records (organization_id, committee_id, event_date);
    CREATE INDEX idx_committee_ops_org_type_status
      ON committee_operational_records (organization_id, record_type, status);
  `);
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query('DROP TABLE IF EXISTS committee_operational_records;');
}
