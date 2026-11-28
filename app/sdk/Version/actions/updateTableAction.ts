import type { TSQLUpdateConfig } from "../types/TSQLUpdateConfig"
import { executeVersionStatements } from "./executeSQLAction"
import { getColumnExistsSQL, getConditionalSQL, getConstraintExistsSQL, getPublicTableSQL, quoteSQLIdentifier, quoteSQLString } from "../functions/schemaSQL"

export async function updateTableAction(config: TSQLUpdateConfig): Promise<void | string> {
  const statements = (config.dropForeignKeys ?? []).map(foreignKey =>
    `ALTER TABLE IF EXISTS ${getPublicTableSQL(foreignKey.table)} DROP CONSTRAINT IF EXISTS ${quoteSQLIdentifier(foreignKey.constraintName)};`,
  )

  if (config.renameTable) {
    const { from, to } = config.renameTable
    const previousTable = getPublicTableSQL(from)
    const nextTable = getPublicTableSQL(to)
    statements.push(getConditionalSQL(
      `to_regclass(${quoteSQLString(previousTable)}) IS NOT NULL AND to_regclass(${quoteSQLString(nextTable)}) IS NULL`,
      `ALTER TABLE ${previousTable} RENAME TO ${quoteSQLIdentifier(to)};`,
    ))
  }

  if (config.renameColumn) {
    const { table, from, to } = config.renameColumn
    const tableSQL = getPublicTableSQL(table)
    statements.push(getConditionalSQL(
      `${getColumnExistsSQL(tableSQL, from)} AND NOT ${getColumnExistsSQL(tableSQL, to)}`,
      `ALTER TABLE ${tableSQL} RENAME COLUMN ${quoteSQLIdentifier(from)} TO ${quoteSQLIdentifier(to)};`,
    ))
  }

  if (config.renameConstraint) {
    const { table, from, to } = config.renameConstraint
    const tableSQL = getPublicTableSQL(table)
    statements.push(getConditionalSQL(
      `${getConstraintExistsSQL(tableSQL, from)} AND NOT ${getConstraintExistsSQL(tableSQL, to)}`,
      `ALTER TABLE ${tableSQL} RENAME CONSTRAINT ${quoteSQLIdentifier(from)} TO ${quoteSQLIdentifier(to)};`,
    ))
  }

  for (const { table, column, defaultValue, nullable } of config.changeColumns ?? []) {
    if (defaultValue?.trim() === "") return `Specify a SQL default expression for ${table}.${column}.`
    const clauses: string[] = []
    const alterColumn = `ALTER COLUMN ${quoteSQLIdentifier(column)}`
    if (defaultValue !== undefined) {
      clauses.push(defaultValue === null ? `${alterColumn} DROP DEFAULT` : `${alterColumn} SET DEFAULT ${defaultValue}`)
    }
    if (nullable !== undefined) clauses.push(`${alterColumn} ${nullable ? "DROP" : "SET"} NOT NULL`)
    if (clauses.length) statements.push(`ALTER TABLE ${getPublicTableSQL(table)} ${clauses.join(", ")};`)
  }

  for (const foreignKey of config.addForeignKeys ?? []) {
    const tableSQL = getPublicTableSQL(foreignKey.table)
    const columns = foreignKey.columns.map(quoteSQLIdentifier).join(", ")
    const referencedColumns = foreignKey.references.columns.map(quoteSQLIdentifier).join(", ")
    statements.push(getConditionalSQL(
      `NOT ${getConstraintExistsSQL(tableSQL, foreignKey.constraintName)}`,
      `ALTER TABLE ${tableSQL} ADD CONSTRAINT ${quoteSQLIdentifier(foreignKey.constraintName)}
        FOREIGN KEY (${columns}) REFERENCES ${getPublicTableSQL(foreignKey.references.table)} (${referencedColumns})
        ON DELETE ${foreignKey.onDelete ?? "NO ACTION"} ON UPDATE ${foreignKey.onUpdate ?? "NO ACTION"};`,
    ))
  }

  return executeVersionStatements(statements, config.verbose)
}
