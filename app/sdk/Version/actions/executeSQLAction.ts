import { supabaseAdmin } from "@/libs/supabase/supabaseAdmin"

export async function executeSQLAction(sql: string): Promise<void | string> {
  if (!sql.trim()) return

  const { error } = await supabaseAdmin.rpc("execute_any_sql", { query: sql })
  if (!error) return
  if (error.code === "PGRST202") return "Apply the one-time versioning SQL in the Supabase project."
  return `${error.code}: ${error.message}`
}

export async function executeVersionStatements(statements: string[], verbose = true): Promise<void | string> {
  if (!statements.length) return

  const error = await executeSQLAction(statements.join("\n"))
  if (!error && verbose) console.log(`Applied ${statements.length} schema statements.`)
  return error
}
