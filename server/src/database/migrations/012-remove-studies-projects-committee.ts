import { QueryInterface } from "sequelize";

/**
 * "Estudos e Projectos" não é uma comissão existente na estrutura local.
 * Projectos continuam a ser geridos no módulo próprio; as comissões antigas
 * com esta classificação passam para "Outra comissão", sem apagar registos.
 */
export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(
    "UPDATE committees SET committee_type_code = 'OTHER' WHERE committee_type_code = 'STUDIES_PROJECTS' OR committee_type_code IS NULL"
  );
}

export async function down(_queryInterface: QueryInterface): Promise<void> {
  // Reclassificação intencionalmente não reversível: OTHER também pode ser
  // utilizado por comissões criadas depois desta migração.
}
