export function quoteSQLIdentifier(identifier: string): string {
  return '"' + identifier.replaceAll('"', '""') + '"'
}

export function quoteSQLString(value: string): string {
  return "E'" + value.replaceAll("\\", "\\\\").replaceAll("'", "''") + "'"
}

export function getPublicTableSQL(table: string): string {
  return `public.${quoteSQLIdentifier(table)}`
}

export function getColumnExistsSQL(tableSQL: string, column: string): string {
  return `EXISTS (
    SELECT FROM pg_catalog.pg_attribute
    WHERE attrelid = to_regclass(${quoteSQLString(tableSQL)}) AND attname = ${quoteSQLString(column)}
      AND attnum > 0 AND NOT attisdropped
  )`
}

export function getConstraintExistsSQL(tableSQL: string, constraint: string): string {
  return `EXISTS (
    SELECT FROM pg_catalog.pg_constraint
    WHERE conrelid = to_regclass(${quoteSQLString(tableSQL)}) AND conname = ${quoteSQLString(constraint)}
  )`
}

export function getConditionalSQL(condition: string, statement: string): string {
  return `DO ${quoteSQLString(`BEGIN
    IF ${condition} THEN
      ${statement}
    END IF;
  END;`)};`
}
