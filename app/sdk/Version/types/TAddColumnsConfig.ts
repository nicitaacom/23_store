export type TAddColumnsConfig = {
  columns: {
    name: string
    type: string
    /** SQL expression, for example "'pending'" or "now()". */
    defaultValue?: string
    /** Set to true to allow nulls in the new column. */
    isNullable?: boolean
    isArray?: boolean
  }[]
  verbose?: boolean
}
