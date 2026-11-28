export type TMigrationConfig = {
  oldColumns: string[]
  newColumns: {
    name: string
    type: string
    defaultValue: string
  }[]
  columnMappings: {
    from: string[] // Can be 1 or 2 columns
    to: string
    format: string
  }[]
}
