import type { TAddColumnsConfig } from "../types/TAddColumnsConfig"
import { executeVersionStatements } from "./executeSQLAction"
import { getPublicTableSQL, quoteSQLIdentifier } from "../functions/schemaSQL"

export function addColumnsToTablesAction(tableNames: string[], config: TAddColumnsConfig): Promise<void | string> {
  const clauses = config.columns.map(column => {
    const array = column.isArray ? "[]" : ""
    const defaultClause = column.defaultValue === undefined ? "" : ` DEFAULT ${column.defaultValue}`
    const notNull = column.isNullable ? "" : " NOT NULL"
    return `ADD COLUMN IF NOT EXISTS ${quoteSQLIdentifier(column.name)} ${column.type}${array}${defaultClause}${notNull}`
  })
  if (!clauses.length) return Promise.resolve()

  const statements = tableNames.map(table => `ALTER TABLE ${getPublicTableSQL(table)} ${clauses.join(", ")};`)
  return executeVersionStatements(statements, config.verbose)
}
