import { createClient } from "@supabase/supabase-js"

import type { Database } from "@/ts/types_db"

const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
if (!secretKey) throw new Error("Configure the Supabase service-role key.")

export const supabaseAdmin = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  secretKey,
)

export default supabaseAdmin
