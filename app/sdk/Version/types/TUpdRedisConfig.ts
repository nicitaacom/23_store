export type TUpdRedisConfig = {
  key: string
  /** Properties to merge or remove. Array deletion also accepts a string element to remove. */
  data: unknown
  mode: "push" | "delete"
  update: "array" | "object"
}
