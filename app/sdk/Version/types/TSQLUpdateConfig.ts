import type { TExactChangeColumnConfig } from "./TExactChangeColumnConfig"

export type TSQLUpdateConfig = {
  dropForeignKeys?: Array<{
    table: string
    constraintName: string
  }>
  addForeignKeys?: Array<{
    table: string
    columns: string[]
    references: { table: string; columns: string[] }
    constraintName: string
    onDelete?: "CASCADE" | "SET NULL" | "RESTRICT" | "NO ACTION"
    onUpdate?: "CASCADE" | "SET NULL" | "RESTRICT" | "NO ACTION"
  }>
  renameTable?: { from: string; to: string }
  renameColumn?: { table: string; from: string; to: string }
  renameConstraint?: { table: string; from: string; to: string }
  changeColumns?: TExactChangeColumnConfig[]
  verbose?: boolean
}
