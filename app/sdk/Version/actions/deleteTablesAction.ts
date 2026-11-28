import type { TDeleteTablesConfig } from "../types/TDeleteTablesConfig"
import { executeVersionStatements } from "./executeSQLAction"
import { getPublicTableSQL } from "../functions/schemaSQL"

export function deleteTablesAction(config: TDeleteTablesConfig): Promise<void | string> {
  const statements = config.deleteTableNames.map(table => `DROP TABLE IF EXISTS ${getPublicTableSQL(table)} CASCADE;`)
  return executeVersionStatements(statements, config.verbose)
}
