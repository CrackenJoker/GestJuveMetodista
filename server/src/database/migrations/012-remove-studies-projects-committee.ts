import { QueryInterface } from "sequelize";

/**
 * "Estudos e Projectos" não é uma comissão existente na estrutura local.
 * Projectos continuam a ser geridos no módulo próprio; as comissões antigas
 * com esta classificação passam para "Outra comissão", sem apagar registos.
 */
export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(`
    UPDATE committees
       SET committee_type_code = 'OTHER'
     WHERE committee_type_code = 'STUDIES_PROJECTS'
        OR committee_type_code IS NULL;
    ALTER TABLE committees ALTER COLUMN committee_type_code SET NOT NULL;

    UPDATE activity_catalog ac
       SET committee_type_code = 'OTHER',
           code = CASE
             WHEN EXISTS (
               SELECT 1 FROM activity_catalog other
                WHERE other.organization_id = ac.organization_id
                  AND other.committee_type_code = 'OTHER'
                  AND other.code = ac.code
                  AND other.id <> ac.id
             ) THEN 'LEGACY_' || substr(md5(ac.id::text), 1, 12)
             ELSE ac.code
           END
     WHERE ac.committee_type_code = 'STUDIES_PROJECTS';

    ALTER TABLE committees DROP CONSTRAINT IF EXISTS ck_committee_type_code;
    ALTER TABLE committees ADD CONSTRAINT ck_committee_type_code CHECK (
      committee_type_code IN (
        'EVANGELISM','COMMUNICATION_INFORMATION','FRATERNITY_ECUMENISM','CULTURE',
        'SOCIAL_COMMUNITY','RECREATION_SPORTS','ADOLESCENTS','OTHER'
      )
    );

    ALTER TABLE activity_catalog DROP CONSTRAINT IF EXISTS ck_activity_catalog_committee_type;
    ALTER TABLE activity_catalog ADD CONSTRAINT ck_activity_catalog_committee_type CHECK (
      committee_type_code IN (
        'EVANGELISM','COMMUNICATION_INFORMATION','FRATERNITY_ECUMENISM','CULTURE',
        'SOCIAL_COMMUNITY','RECREATION_SPORTS','ADOLESCENTS','OTHER'
      )
    );
  `);
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  // Os dados reclassificados mantêm-se em OTHER para não reconstruir uma
  // comissão que a estrutura local não reconhece. O rollback apenas volta
  // a permitir o código antigo ao nível das constraints.
  await queryInterface.sequelize.query(`
    ALTER TABLE committees ALTER COLUMN committee_type_code DROP NOT NULL;
    ALTER TABLE committees DROP CONSTRAINT IF EXISTS ck_committee_type_code;
    ALTER TABLE committees ADD CONSTRAINT ck_committee_type_code CHECK (
      committee_type_code IS NULL OR committee_type_code IN (
        'EVANGELISM','COMMUNICATION_INFORMATION','FRATERNITY_ECUMENISM','CULTURE',
        'SOCIAL_COMMUNITY','RECREATION_SPORTS','STUDIES_PROJECTS','ADOLESCENTS','OTHER'
      )
    );
    ALTER TABLE activity_catalog DROP CONSTRAINT IF EXISTS ck_activity_catalog_committee_type;
    ALTER TABLE activity_catalog ADD CONSTRAINT ck_activity_catalog_committee_type CHECK (
      committee_type_code IN (
        'EVANGELISM','COMMUNICATION_INFORMATION','FRATERNITY_ECUMENISM','CULTURE',
        'SOCIAL_COMMUNITY','RECREATION_SPORTS','STUDIES_PROJECTS','ADOLESCENTS','OTHER'
      )
    );
  `);
}
