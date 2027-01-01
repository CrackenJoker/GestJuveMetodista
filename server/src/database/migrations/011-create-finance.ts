import { DataTypes, QueryInterface, literal } from "sequelize";

export async function up(q: QueryInterface): Promise<void> {
  await q.createTable("finance_accounts", {
    id:{type:DataTypes.UUID,primaryKey:true,defaultValue:literal("gen_random_uuid()")},
    organization_id:{type:DataTypes.UUID,allowNull:false,references:{model:"organizations",key:"id"},onDelete:"RESTRICT"},
    name:{type:DataTypes.STRING(120),allowNull:false},
    account_type:{type:DataTypes.STRING(20),allowNull:false},
    opening_balance:{type:DataTypes.DECIMAL(14,2),allowNull:false,defaultValue:0},
    currency:{type:DataTypes.STRING(3),allowNull:false,defaultValue:"AOA"},
    description:{type:DataTypes.STRING(500),allowNull:true},
    is_active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
    created_by:{type:DataTypes.UUID,allowNull:false,references:{model:"users",key:"id"},onDelete:"RESTRICT"},
    created_at:{type:DataTypes.DATE,allowNull:false,defaultValue:literal("CURRENT_TIMESTAMP")},
    updated_at:{type:DataTypes.DATE,allowNull:false,defaultValue:literal("CURRENT_TIMESTAMP")}
  });
  await q.addIndex("finance_accounts",["organization_id","name"],{unique:true,name:"uq_finance_account_org_name"});
  await q.createTable("finance_budgets", {
    id:{type:DataTypes.UUID,primaryKey:true,defaultValue:literal("gen_random_uuid()")},
    organization_id:{type:DataTypes.UUID,allowNull:false,references:{model:"organizations",key:"id"},onDelete:"RESTRICT"},
    fiscal_year:{type:DataTypes.SMALLINT,allowNull:false},
    title:{type:DataTypes.STRING(160),allowNull:false},
    period_start:{type:DataTypes.DATEONLY,allowNull:false},
    period_end:{type:DataTypes.DATEONLY,allowNull:false},
    status:{type:DataTypes.STRING(20),allowNull:false,defaultValue:"DRAFT"},
    notes:{type:DataTypes.TEXT,allowNull:true},
    created_by:{type:DataTypes.UUID,allowNull:false,references:{model:"users",key:"id"},onDelete:"RESTRICT"},
    submitted_at:{type:DataTypes.DATE,allowNull:true},
    approved_by:{type:DataTypes.UUID,allowNull:true,references:{model:"users",key:"id"},onDelete:"RESTRICT"},
    approved_at:{type:DataTypes.DATE,allowNull:true},
    created_at:{type:DataTypes.DATE,allowNull:false,defaultValue:literal("CURRENT_TIMESTAMP")},
    updated_at:{type:DataTypes.DATE,allowNull:false,defaultValue:literal("CURRENT_TIMESTAMP")}
  });
  await q.addIndex("finance_budgets",["organization_id","fiscal_year"],{name:"ix_finance_budgets_org_year"});
  await q.createTable("finance_budget_lines", {
    id:{type:DataTypes.UUID,primaryKey:true,defaultValue:literal("gen_random_uuid()")},
    organization_id:{type:DataTypes.UUID,allowNull:false,references:{model:"organizations",key:"id"},onDelete:"RESTRICT"},
    budget_id:{type:DataTypes.UUID,allowNull:false,references:{model:"finance_budgets",key:"id"},onDelete:"CASCADE"},
    direction:{type:DataTypes.STRING(10),allowNull:false},
    category:{type:DataTypes.STRING(100),allowNull:false},
    description:{type:DataTypes.STRING(300),allowNull:true},
    planned_amount:{type:DataTypes.DECIMAL(14,2),allowNull:false},
    created_at:{type:DataTypes.DATE,allowNull:false,defaultValue:literal("CURRENT_TIMESTAMP")},
    updated_at:{type:DataTypes.DATE,allowNull:false,defaultValue:literal("CURRENT_TIMESTAMP")}
  });
  await q.addIndex("finance_budget_lines",["organization_id","budget_id"],{name:"ix_finance_budget_lines_org_budget"});
  await q.createTable("finance_contributions", {
    id:{type:DataTypes.UUID,primaryKey:true,defaultValue:literal("gen_random_uuid()")},
    organization_id:{type:DataTypes.UUID,allowNull:false,references:{model:"organizations",key:"id"},onDelete:"RESTRICT"},
    participant_id:{type:DataTypes.UUID,allowNull:true,references:{model:"organization_participants",key:"id"},onDelete:"RESTRICT"},
    title:{type:DataTypes.STRING(160),allowNull:false},
    contribution_type:{type:DataTypes.STRING(30),allowNull:false,defaultValue:"VOLUNTARY"},
    expected_amount:{type:DataTypes.DECIMAL(14,2),allowNull:false},
    due_date:{type:DataTypes.DATEONLY,allowNull:true},
    period_label:{type:DataTypes.STRING(80),allowNull:true},
    notes:{type:DataTypes.TEXT,allowNull:true},
    status:{type:DataTypes.STRING(20),allowNull:false,defaultValue:"OPEN"},
    created_by:{type:DataTypes.UUID,allowNull:false,references:{model:"users",key:"id"},onDelete:"RESTRICT"},
    created_at:{type:DataTypes.DATE,allowNull:false,defaultValue:literal("CURRENT_TIMESTAMP")},
    updated_at:{type:DataTypes.DATE,allowNull:false,defaultValue:literal("CURRENT_TIMESTAMP")}
  });
  await q.addIndex("finance_contributions",["organization_id","participant_id"],{name:"ix_finance_contributions_org_member"});
  await q.createTable("finance_transactions", {
    id:{type:DataTypes.UUID,primaryKey:true,defaultValue:literal("gen_random_uuid()")},
    organization_id:{type:DataTypes.UUID,allowNull:false,references:{model:"organizations",key:"id"},onDelete:"RESTRICT"},
    account_id:{type:DataTypes.UUID,allowNull:false,references:{model:"finance_accounts",key:"id"},onDelete:"RESTRICT"},
    budget_line_id:{type:DataTypes.UUID,allowNull:true,references:{model:"finance_budget_lines",key:"id"},onDelete:"RESTRICT"},
    contribution_id:{type:DataTypes.UUID,allowNull:true,references:{model:"finance_contributions",key:"id"},onDelete:"RESTRICT"},
    participant_id:{type:DataTypes.UUID,allowNull:true,references:{model:"organization_participants",key:"id"},onDelete:"RESTRICT"},
    direction:{type:DataTypes.STRING(10),allowNull:false},
    category:{type:DataTypes.STRING(100),allowNull:false},
    description:{type:DataTypes.STRING(240),allowNull:false},
    amount:{type:DataTypes.DECIMAL(14,2),allowNull:false},
    transaction_date:{type:DataTypes.DATEONLY,allowNull:false},
    payment_method:{type:DataTypes.STRING(20),allowNull:false},
    reference_number:{type:DataTypes.STRING(100),allowNull:true},
    counterparty:{type:DataTypes.STRING(160),allowNull:true},
    proof_reference:{type:DataTypes.STRING(500),allowNull:true},
    notes:{type:DataTypes.TEXT,allowNull:true},
    status:{type:DataTypes.STRING(20),allowNull:false,defaultValue:"DRAFT"},
    created_by:{type:DataTypes.UUID,allowNull:false,references:{model:"users",key:"id"},onDelete:"RESTRICT"},
    submitted_at:{type:DataTypes.DATE,allowNull:true},
    approved_by:{type:DataTypes.UUID,allowNull:true,references:{model:"users",key:"id"},onDelete:"RESTRICT"},
    approved_at:{type:DataTypes.DATE,allowNull:true},
    created_at:{type:DataTypes.DATE,allowNull:false,defaultValue:literal("CURRENT_TIMESTAMP")},
    updated_at:{type:DataTypes.DATE,allowNull:false,defaultValue:literal("CURRENT_TIMESTAMP")}
  });
  await q.addIndex("finance_transactions",["organization_id","transaction_date"],{name:"ix_finance_transactions_org_date"});
  await q.addIndex("finance_transactions",["organization_id","status","direction"],{name:"ix_finance_transactions_org_status"});
  await q.createTable("finance_audit_logs", {
    id:{type:DataTypes.UUID,primaryKey:true,defaultValue:literal("gen_random_uuid()")},
    organization_id:{type:DataTypes.UUID,allowNull:false,references:{model:"organizations",key:"id"},onDelete:"RESTRICT"},
    actor_user_id:{type:DataTypes.UUID,allowNull:false,references:{model:"users",key:"id"},onDelete:"RESTRICT"},
    entity_type:{type:DataTypes.STRING(30),allowNull:false},
    entity_id:{type:DataTypes.UUID,allowNull:false},
    action:{type:DataTypes.STRING(30),allowNull:false},
    details:{type:DataTypes.JSONB,allowNull:false,defaultValue:{}},
    created_at:{type:DataTypes.DATE,allowNull:false,defaultValue:literal("CURRENT_TIMESTAMP")}
  });
  await q.addIndex("finance_audit_logs",["organization_id","entity_type","entity_id","created_at"],{name:"ix_finance_audit_entity"});

  await q.createTable("finance_statements", {
    id:{type:DataTypes.UUID,primaryKey:true,defaultValue:literal("gen_random_uuid()")},
    organization_id:{type:DataTypes.UUID,allowNull:false,references:{model:"organizations",key:"id"},onDelete:"RESTRICT"},
    period_start:{type:DataTypes.DATEONLY,allowNull:false},
    period_end:{type:DataTypes.DATEONLY,allowNull:false},
    introduction:{type:DataTypes.TEXT,allowNull:true},
    constitution:{type:DataTypes.TEXT,allowNull:true},
    objectives:{type:DataTypes.TEXT,allowNull:true},
    work_developed:{type:DataTypes.TEXT,allowNull:true},
    participations:{type:DataTypes.TEXT,allowNull:true},
    difficulties:{type:DataTypes.TEXT,allowNull:true},
    perspectives:{type:DataTypes.TEXT,allowNull:true},
    financial_state:{type:DataTypes.STRING(30),allowNull:true},
    characterization:{type:DataTypes.TEXT,allowNull:true},
    conclusion:{type:DataTypes.TEXT,allowNull:true},
    status:{type:DataTypes.STRING(20),allowNull:false,defaultValue:"DRAFT"},
    created_by:{type:DataTypes.UUID,allowNull:false,references:{model:"users",key:"id"},onDelete:"RESTRICT"},
    submitted_at:{type:DataTypes.DATE,allowNull:true},
    reviewed_by:{type:DataTypes.UUID,allowNull:true,references:{model:"users",key:"id"},onDelete:"RESTRICT"},
    reviewed_at:{type:DataTypes.DATE,allowNull:true},
    created_at:{type:DataTypes.DATE,allowNull:false,defaultValue:literal("CURRENT_TIMESTAMP")},
    updated_at:{type:DataTypes.DATE,allowNull:false,defaultValue:literal("CURRENT_TIMESTAMP")}
  });
  await q.addIndex("finance_statements",["organization_id","period_start","period_end"],{unique:true,name:"uq_finance_statement_period"});

  await q.sequelize.query(`
    ALTER TABLE finance_accounts ADD CONSTRAINT ck_finance_account_type CHECK (account_type IN ('CASH','BANK','MOBILE'));
    ALTER TABLE finance_budgets ADD CONSTRAINT ck_finance_budget_status CHECK (status IN ('DRAFT','PENDING','APPROVED','RETURNED'));
    ALTER TABLE finance_budget_lines ADD CONSTRAINT ck_finance_budget_line_direction CHECK (direction IN ('INCOME','EXPENSE'));
    ALTER TABLE finance_budget_lines ADD CONSTRAINT ck_finance_budget_line_amount CHECK (planned_amount >= 0);
    ALTER TABLE finance_contributions ADD CONSTRAINT ck_finance_contribution_type CHECK (contribution_type IN ('VOLUNTARY','QUOTA','OFFERING','SPECIAL','EVENT','OTHER'));
    ALTER TABLE finance_contributions ADD CONSTRAINT ck_finance_contribution_amount CHECK (expected_amount > 0);
    ALTER TABLE finance_contributions ADD CONSTRAINT ck_finance_contribution_status CHECK (status IN ('OPEN','CLOSED','CANCELLED'));
    ALTER TABLE finance_transactions ADD CONSTRAINT ck_finance_transaction_direction CHECK (direction IN ('INCOME','EXPENSE'));
    ALTER TABLE finance_transactions ADD CONSTRAINT ck_finance_transaction_amount CHECK (amount > 0);
    ALTER TABLE finance_transactions ADD CONSTRAINT ck_finance_transaction_method CHECK (payment_method IN ('CASH','BANK_TRANSFER','MOBILE_MONEY','CARD','OTHER'));
    ALTER TABLE finance_transactions ADD CONSTRAINT ck_finance_transaction_status CHECK (status IN ('DRAFT','PENDING','APPROVED','RETURNED','REJECTED'));
  `);
}
export async function down(q: QueryInterface): Promise<void> {
  await q.dropTable("finance_statements");
  await q.dropTable("finance_audit_logs");
  await q.dropTable("finance_transactions");
  await q.dropTable("finance_contributions");
  await q.dropTable("finance_budget_lines");
  await q.dropTable("finance_budgets");
  await q.dropTable("finance_accounts");
}
