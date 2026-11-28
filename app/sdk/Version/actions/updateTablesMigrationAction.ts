import type { TMigrationConfig } from "../types/TMigrationConfig"
import { executeVersionStatements } from "./executeSQLAction"
import { getColumnExistsSQL, getPublicTableSQL, quoteSQLIdentifier, quoteSQLString } from "../functions/schemaSQL"

function getMappedValueSQL(mapping: TMigrationConfig["columnMappings"][number]): string {
  return mapping.format.split(/(\{[01]\})/).map(part => {
    if (part === "{0}") return `${quoteSQLIdentifier(mapping.from[0])}::text`
    if (part === "{1}") return `${quoteSQLIdentifier(mapping.from[1])}::text`
    return quoteSQLString(part)
  }).join(" || ")
}

export async function updateTablesMigrationAction(tableNames: string[], config: TMigrationConfig): Promise<void | string> {
  if (!tableNames.length) return
  if (!config.oldColumns.length || !config.newColumns.length) return "Specify the old and new columns for the migration."

  const newColumns = new Map(config.newColumns.map(column => [column.name, column]))
  if (config.oldColumns.some(column => newColumns.has(column))) return "Use different names for the old and new columns."
  for (const mapping of config.columnMappings) {
    if (!newColumns.has(mapping.to)) return `Unknown new column ${mapping.to}.`
    if (mapping.from.length < 1 || mapping.from.length > 2 || (mapping.format.includes("{1}") && mapping.from.length < 2)) {
      return `Specify one or two source columns for ${mapping.to}.`
    }
  }

  const sourceColumns = new Set([...config.oldColumns, ...config.columnMappings.flatMap(mapping => mapping.from)])
  const statements = [...new Set(tableNames)].sort().map(table => {
    const tableSQL = getPublicTableSQL(table)
    const oldColumnsExist = config.oldColumns.map(column => getColumnExistsSQL(tableSQL, column)).join(" OR ")
    const sourceColumnsExist = [...sourceColumns].map(column => getColumnExistsSQL(tableSQL, column)).join(" AND ")

    const addColumns = config.newColumns.map(column =>
      `ADD COLUMN IF NOT EXISTS ${quoteSQLIdentifier(column.name)} ${column.type} DEFAULT ${quoteSQLString(column.defaultValue)}`,
    )
    const updateColumns = config.columnMappings.map(mapping => {
      const destination = newColumns.get(mapping.to)!
      const condition = mapping.from.map(column => `${quoteSQLIdentifier(column)} IS NOT NULL`).join(" AND ")
      return `UPDATE ${tableSQL} SET ${quoteSQLIdentifier(mapping.to)} = (${getMappedValueSQL(mapping)})::${destination.type}
        WHERE ${condition};`
    })
    const fillDefaults = config.newColumns.map(column =>
      `UPDATE ${tableSQL} SET ${quoteSQLIdentifier(column.name)} = ${quoteSQLString(column.defaultValue)}
        WHERE ${quoteSQLIdentifier(column.name)} IS NULL;`,
    )
    const setNotNull = config.newColumns.map(column => `ALTER COLUMN ${quoteSQLIdentifier(column.name)} SET NOT NULL`)
    const dropColumns = config.oldColumns.map(column => `DROP COLUMN IF EXISTS ${quoteSQLIdentifier(column)}`)

    return `DO ${quoteSQLString(`BEGIN
      LOCK TABLE ${tableSQL} IN ACCESS EXCLUSIVE MODE;
      IF NOT (${oldColumnsExist}) THEN RETURN; END IF;
      IF NOT (${sourceColumnsExist}) THEN
        RAISE EXCEPTION USING MESSAGE = ${quoteSQLString(`Source columns are missing from ${table}.`)};
      END IF;
      ALTER TABLE ${tableSQL} ${addColumns.join(", ")};
      ${updateColumns.join("\n")}
      ${fillDefaults.join("\n")}
      ALTER TABLE ${tableSQL} ${[...setNotNull, ...dropColumns].join(", ")};
    END;`)};`
  })
  return executeVersionStatements(statements)
}
