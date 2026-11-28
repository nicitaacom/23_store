import type { SupabaseClient } from "@supabase/supabase-js"

import { supabaseAdmin } from "@/libs/supabase/supabaseAdmin"

export async function appendDBRowsAction(tableName: string, rows: Record<string, unknown>[]): Promise<void | string> {
  if (!rows.length) return

  // A version can insert into a new table before its TypeScript types are available.
  const { error } = await (supabaseAdmin as SupabaseClient)
    .from(tableName)
    .upsert(rows, { ignoreDuplicates: true, defaultToNull: false })

  if (error) return `${error.code}: ${error.message}`
}
