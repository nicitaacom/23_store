import { setTimeout } from "node:timers/promises"

import { announcementVersion, updateV_0_1_2 } from "./v0/v.0.1/v.0.1.2/update_v.0.1.2"
import { schemaVersion, updateV_0_1_1 } from "./v0/v.0.1/v.0.1.1/update_v.0.1.1"
import { supabaseAdmin } from "@/libs/supabase/supabaseAdmin"

// ❌ An admin visits Jokik and a matching user ID starts the production update.
// ✅ Merge your reviewed PR into development. GitHub Actions applies pending versions without manual SQL.
// The runner operates outside website requests and skips completed versions in 23_versions.

// Examples for future version comments
// 🗑️ Remove an obsolete property from a store Redis key.
// 🔄 Append missing rows to "23_categories" and keep existing rows.
// 🔧 Read the cleanup token from Vault in the storage cron job.
// 🔒 Add an owner-only DELETE policy to "23_products".
// ✚ Add a column to "23_users" with a default for existing rows.
// ✏️ Rename a column in "23_products" and keep its values.
// ⏰ Add a cron job for expired anonymous tickets.
// 📧 Send confirmed users a Jokik release announcement.

const versions = [
  { version: schemaVersion, type: "schema", update: updateV_0_1_1 }, // 🔧 Create missing store schema and cron jobs.
  { version: announcementVersion, type: "announcement", update: updateV_0_1_2 }, // 📧 Announce Jokik 0.1.2.
] as const

// Bump package.json when adding a new version.

export async function selectVersionStatus() {
  const { data, error } = await supabaseAdmin.from("23_versions").select("version, applied_at")
  if (error && error.code !== "PGRST205" && error.code !== "42P01") return `${error.code}: ${error.message}`

  const appliedVersions = new Map(data?.map(row => [row.version, row.applied_at]))
  return versions.map(({ version, type }) => ({
    version,
    type,
    status: !appliedVersions.has(version) ? "pending" : appliedVersions.get(version) ? "applied" : "started",
  }))
}

export async function applyVersions(announce: boolean) {
  let selectVersionStatusResp = await selectVersionStatus()
  if (typeof selectVersionStatusResp === "string") return selectVersionStatusResp

  for (const release of versions) {
    if (release.type === "announcement" && !announce) continue
    if (selectVersionStatusResp.some(row => row.version === release.version && row.status === "applied")) continue

    const error = await release.update()
    if (error) return `Version ${release.version}: ${error}`

    // Wait for PostgREST to expose the newly committed tables.
    for (let attempt = 0; attempt < 10; attempt++) {
      selectVersionStatusResp = await selectVersionStatus()
      if (typeof selectVersionStatusResp === "string") return selectVersionStatusResp
      if (selectVersionStatusResp.some(row => row.version === release.version && row.status === "applied")) break
      if (attempt === 9) return `Version ${release.version} is still pending. Run the version command again.`
      await setTimeout(300)
    }
  }

  return selectVersionStatusResp
}
