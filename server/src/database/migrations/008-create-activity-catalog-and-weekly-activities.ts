import { DataTypes, QueryInterface, literal } from "sequelize";

const catalogue: Array<[string,string,string,string,string]> = [
  ["EVANGELISM","PRAYER_WORSHIP","Culto de oração","WORSHIP","Culto dedicado à oração e comunhão."],
  ["EVANGELISM","TESTIMONY_WORSHIP","Culto de testemunho","WORSHIP","Culto com testemunhos e reflexão."],
  ["EVANGELISM","BIBLE_STUDY","Estudo bíblico","FORMATION","Estudo bíblico ou doutrinário."],
  ["EVANGELISM","EVANGELISTIC_TALK","Palestra evangelística","FORMATION","Palestra de carácter evangelístico."],
  ["EVANGELISM","SPIRITUAL_RETREAT","Retiro espiritual","WORSHIP","Retiro de oração, reflexão e crescimento espiritual."],
  ["EVANGELISM","EVANGELISM_CAMPAIGN","Campanha de evangelização","OUTREACH","Acção de evangelização."],
  ["EVANGELISM","SOCIAL_VISIT","Visita social/pastoral","OUTREACH","Visita a doentes, viúvas ou jovens afastados."],
  ["COMMUNICATION_INFORMATION","NEWSLETTER","Boletim informativo","COMMUNICATION","Produção de boletim informativo."],
  ["COMMUNICATION_INFORMATION","WALL_NEWSPAPER","Jornal mural","COMMUNICATION","Preparação e actualização do jornal mural."],
  ["COMMUNICATION_INFORMATION","EVENT_COVERAGE","Cobertura e divulgação","COMMUNICATION","Registo e divulgação de actividades."],
  ["FRATERNITY_ECUMENISM","INTERDENOMINATIONAL_MEETING","Encontro interdenominacional","FRATERNITY","Encontro com outras denominações."],
  ["FRATERNITY_ECUMENISM","YOUTH_EXCHANGE","Intercâmbio juvenil","FRATERNITY","Intercâmbio e partilha entre grupos juvenis."],
  ["FRATERNITY_ECUMENISM","FELLOWSHIP","Confraternização","FRATERNITY","Actividade de convívio e fraternidade."],
  ["CULTURE","CULTURAL_TALK","Palestra cultural","CULTURAL","Palestra sobre tema cultural."],
  ["CULTURE","ART_EXHIBITION","Exposição artística","CULTURAL","Exposição de arte."],
  ["CULTURE","THEATRE","Apresentação teatral","CULTURAL","Peça ou apresentação teatral."],
  ["CULTURE","POETRY","Recital de poesia","CULTURAL","Recital ou declamação de poesia."],
  ["CULTURE","MUSIC_DANCE","Apresentação musical ou dança","CULTURAL","Apresentação de música ou dança."],
  ["SOCIAL_COMMUNITY","SOLIDARITY_ACTION","Acção de solidariedade","OUTREACH","Apoio a pessoas ou famílias vulneráveis."],
  ["SOCIAL_COMMUNITY","PUBLIC_HEALTH_CAMPAIGN","Campanha de saúde pública","OUTREACH","Acção de sensibilização para saúde."],
  ["SOCIAL_COMMUNITY","LITERACY_ACTION","Acção de alfabetização","FORMATION","Actividade de alfabetização."],
  ["SOCIAL_COMMUNITY","COMMUNITY_ACTION","Acção comunitária","OUTREACH","Intervenção de benefício comunitário."],
  ["RECREATION_SPORTS","SPORTS_TOURNAMENT","Torneio desportivo","SPORTS","Organização de torneio."],
  ["RECREATION_SPORTS","RECREATIONAL_ACTIVITY","Actividade recreativa","RECREATION","Jogos e actividades recreativas."],
  ["RECREATION_SPORTS","YOUTH_TRIP","Passeio juvenil","RECREATION","Passeio ou excursão."],
  ["STUDIES_PROJECTS","THEMATIC_DEBATE","Debate temático","FORMATION","Debate e discussão orientada."],
  ["STUDIES_PROJECTS","RESEARCH","Pesquisa/estudo","FORMATION","Pesquisa ou estudo de tema."],
  ["STUDIES_PROJECTS","TRAINING","Formação de quadros","FORMATION","Formação e capacitação."],
  ["STUDIES_PROJECTS","SUSTAINABILITY_PROJECT","Projecto de sustentabilidade","PROJECT","Iniciativa de sustentabilidade."],
  ["ADOLESCENTS","ADOLESCENT_CLASS","Aula ou estudo temático","FORMATION","Sessão educativa para adolescentes."],
  ["ADOLESCENTS","ADOLESCENT_FOLLOWUP","Acompanhamento de adolescentes","SOCIAL","Acompanhamento e orientação de adolescentes."]
];

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.addColumn("committees", "committee_type_code", { type: DataTypes.STRING(50), allowNull: true });
  await queryInterface.sequelize.query(`
    ALTER TABLE committees ADD CONSTRAINT ck_committee_type_code CHECK (
      committee_type_code IS NULL OR committee_type_code IN (
        'EVANGELISM','COMMUNICATION_INFORMATION','FRATERNITY_ECUMENISM','CULTURE',
        'SOCIAL_COMMUNITY','RECREATION_SPORTS','STUDIES_PROJECTS','ADOLESCENTS','OTHER'
      )
    )
  `);
  await queryInterface.createTable("activity_catalog", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal("gen_random_uuid()") },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "RESTRICT" },
    committee_type_code: { type: DataTypes.STRING(50), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: false },
    name: { type: DataTypes.STRING(140), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    activity_category: { type: DataTypes.STRING(30), allowNull: false },
    form_schema: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    is_system: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    created_by: { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "RESTRICT" },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") }
  });
  await queryInterface.addConstraint("activity_catalog", { fields: ["organization_id","id"], type: "unique", name: "uq_activity_catalog_org_id" });
  await queryInterface.addConstraint("activity_catalog", { fields: ["organization_id","committee_type_code","code"], type: "unique", name: "uq_activity_catalog_org_type_code" });
  await queryInterface.sequelize.query(`
    ALTER TABLE activity_catalog ADD CONSTRAINT ck_activity_catalog_committee_type CHECK (
      committee_type_code IN ('EVANGELISM','COMMUNICATION_INFORMATION','FRATERNITY_ECUMENISM','CULTURE','SOCIAL_COMMUNITY','RECREATION_SPORTS','STUDIES_PROJECTS','ADOLESCENTS','OTHER')
    );
    ALTER TABLE activity_catalog ADD CONSTRAINT ck_activity_catalog_category CHECK (
      activity_category IN ('WORSHIP','FORMATION','OUTREACH','COMMUNICATION','FRATERNITY','CULTURAL','SPORTS','RECREATION','PROJECT','SOCIAL','ADMINISTRATIVE','OTHER')
    );
  `);
  await queryInterface.addColumn("weekly_updates", "legacy_activities", { type: DataTypes.TEXT, allowNull: true });
  await queryInterface.sequelize.query("UPDATE weekly_updates SET legacy_activities = activities");
  await queryInterface.addConstraint("weekly_updates", { fields: ["organization_id", "id"], type: "unique", name: "uq_weekly_update_org_id" });
  await queryInterface.createTable("weekly_activities", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal("gen_random_uuid()") },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "RESTRICT" },
    weekly_update_id: { type: DataTypes.UUID, allowNull: false, references: { model: "weekly_updates", key: "id" }, onDelete: "RESTRICT" },
    catalog_activity_id: { type: DataTypes.UUID, allowNull: true },
    activity_type_code: { type: DataTypes.STRING(80), allowNull: false },
    activity_type_name: { type: DataTypes.STRING(140), allowNull: false },
    activity_category: { type: DataTypes.STRING(30), allowNull: false },
    title: { type: DataTypes.STRING(180), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    objective: { type: DataTypes.TEXT, allowNull: true },
    planned_date: { type: DataTypes.DATEONLY, allowNull: true },
    actual_date: { type: DataTypes.DATEONLY, allowNull: true },
    location: { type: DataTypes.STRING(180), allowNull: true },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "PLANNED" },
    responsible_participant_id: { type: DataTypes.UUID, allowNull: true },
    theme: { type: DataTypes.STRING(180), allowNull: true },
    speaker: { type: DataTypes.STRING(180), allowNull: true },
    presenters: { type: DataTypes.JSONB, allowNull: true },
    outcomes: { type: DataTypes.TEXT, allowNull: true },
    difficulties: { type: DataTypes.TEXT, allowNull: true },
    next_steps: { type: DataTypes.TEXT, allowNull: true },
    status_reason: { type: DataTypes.TEXT, allowNull: true },
    extra_data: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    external_organizer: { type: DataTypes.STRING(180), allowNull: true },
    created_by: { type: DataTypes.UUID, allowNull: false, references: { model: "users", key: "id" }, onDelete: "RESTRICT" },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") }
  });
  await queryInterface.sequelize.query(`
    ALTER TABLE weekly_activities
      ADD CONSTRAINT fk_weekly_activity_update_same_org FOREIGN KEY (organization_id, weekly_update_id)
      REFERENCES weekly_updates (organization_id, id) ON DELETE RESTRICT;
    ALTER TABLE weekly_activities
      ADD CONSTRAINT fk_weekly_activity_catalog_same_org FOREIGN KEY (organization_id, catalog_activity_id)
      REFERENCES activity_catalog (organization_id, id) ON DELETE RESTRICT;
    ALTER TABLE weekly_activities
      ADD CONSTRAINT fk_weekly_activity_responsible_same_org FOREIGN KEY (organization_id, responsible_participant_id)
      REFERENCES organization_participants (organization_id, id) ON DELETE RESTRICT;
    ALTER TABLE weekly_activities ADD CONSTRAINT ck_weekly_activity_status
      CHECK (status IN ('PLANNED','COMPLETED','POSTPONED','CANCELLED','PARTICIPATED'));
    ALTER TABLE weekly_activities ADD CONSTRAINT ck_weekly_activity_dates
      CHECK (status <> 'COMPLETED' OR actual_date IS NOT NULL);
    ALTER TABLE weekly_activities ADD CONSTRAINT ck_weekly_activity_reason
      CHECK (status NOT IN ('POSTPONED','CANCELLED') OR status_reason IS NOT NULL AND length(trim(status_reason)) > 0);
  `);
  await queryInterface.addConstraint("weekly_activities", { fields: ["organization_id","id"], type: "unique", name: "uq_weekly_activity_org_id" });
  await queryInterface.addIndex("weekly_activities", ["organization_id","weekly_update_id"], { name: "ix_weekly_activities_update" });
  await queryInterface.addIndex("weekly_activities", ["organization_id","status","planned_date"], { name: "ix_weekly_activities_status_date" });
  await queryInterface.createTable("weekly_activity_collaborators", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: literal("gen_random_uuid()") },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "RESTRICT" },
    weekly_activity_id: { type: DataTypes.UUID, allowNull: false },
    committee_id: { type: DataTypes.UUID, allowNull: true },
    project_id: { type: DataTypes.UUID, allowNull: true },
    collaboration_role: { type: DataTypes.STRING(100), allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") }
  });
  await queryInterface.sequelize.query(`
    ALTER TABLE weekly_activity_collaborators ADD CONSTRAINT fk_activity_collaborator_activity_same_org
      FOREIGN KEY (organization_id, weekly_activity_id) REFERENCES weekly_activities (organization_id, id) ON DELETE RESTRICT;
    ALTER TABLE weekly_activity_collaborators ADD CONSTRAINT fk_activity_collaborator_committee_same_org
      FOREIGN KEY (organization_id, committee_id) REFERENCES committees (organization_id, id) ON DELETE RESTRICT;
    ALTER TABLE weekly_activity_collaborators ADD CONSTRAINT fk_activity_collaborator_project_same_org
      FOREIGN KEY (organization_id, project_id) REFERENCES projects (organization_id, id) ON DELETE RESTRICT;
    ALTER TABLE weekly_activity_collaborators ADD CONSTRAINT ck_activity_collaborator_target
      CHECK (num_nonnulls(committee_id, project_id) = 1);
  `);
  await queryInterface.sequelize.query(`
    CREATE UNIQUE INDEX uq_activity_collaborator_committee ON weekly_activity_collaborators (weekly_activity_id, committee_id) WHERE committee_id IS NOT NULL;
    CREATE UNIQUE INDEX uq_activity_collaborator_project ON weekly_activity_collaborators (weekly_activity_id, project_id) WHERE project_id IS NOT NULL;
  `);
  for (const [type, code, name, category, description] of catalogue) {
    await queryInterface.sequelize.query(`
      INSERT INTO activity_catalog (organization_id, committee_type_code, code, name, description, activity_category, form_schema, is_system, is_active, sort_order)
      SELECT id, :type, :code, :name, :description, :category, :schema::jsonb, TRUE, TRUE, :sort
      FROM organizations
      ON CONFLICT (organization_id, committee_type_code, code) DO NOTHING
    `, { replacements: { type, code, name, description, category, schema: category === "WORSHIP" ? JSON.stringify({ fields: ["theme","speaker","presenters"] }) : "{}", sort: catalogue.findIndex(item => item[1] === code) + 1 } });
  }
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable("weekly_activity_collaborators");
  await queryInterface.dropTable("weekly_activities");
  await queryInterface.removeConstraint("weekly_updates", "uq_weekly_update_org_id");
  await queryInterface.removeColumn("weekly_updates", "legacy_activities");
  await queryInterface.dropTable("activity_catalog");
  await queryInterface.sequelize.query("ALTER TABLE committees DROP CONSTRAINT IF EXISTS ck_committee_type_code");
  await queryInterface.removeColumn("committees", "committee_type_code");
}
