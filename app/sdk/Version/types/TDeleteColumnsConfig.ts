export type TDeleteColumnsConfig = {
  columns: { name: string; cascade?: boolean }[]
  verbose?: boolean
}
