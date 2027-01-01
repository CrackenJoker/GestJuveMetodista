import { DataTypes, QueryInterface } from "sequelize";

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.addColumn("users", "must_change_password", {
    type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false
  });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeColumn("users", "must_change_password");
}
