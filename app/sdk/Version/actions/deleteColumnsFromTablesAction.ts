import type { TDeleteColumnsConfig } from "../types/TDeleteColumnsConfig"
import { executeVersionStatements } from "./executeSQLAction"
import { getPublicTableSQL, quoteSQLIdentifier } from "../functions/schemaSQL"

export function deleteColumnsFromTablesAction(tableNames: string[], config: TDeleteColumnsConfig): Promise<void | string> {
  const clauses = config.columns.map(column =>
    `DROP COLUMN IF EXISTS ${quoteSQLIdentifier(column.name)}${column.cascade ? " CASCADE" : ""}`,
  )
  if (!clauses.length) return Promise.resolve()

  const statements = tableNames.map(table => `ALTER TABLE IF EXISTS ${getPublicTableSQL(table)} ${clauses.join(", ")};`)
  return executeVersionStatements(statements, config.verbose)
}
