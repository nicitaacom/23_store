import { supabaseAdmin } from "@/libs/supabase/supabaseAdmin"

// eslint-disable-next-line local-rules/db-redis-verb-naming -- Calls the Supabase function that lists public tables.
export async function selectDBAllTableNamesAction(): Promise<string[] | string> {
  const { data, error } = await supabaseAdmin.rpc("get_all_table_names")
  if (error?.code === "PGRST202") return "Apply the one-time versioning SQL in the Supabase project."
  if (error) return `${error.code}: ${error.message}`
  return data?.map(row => row.table_name) ?? []
}
