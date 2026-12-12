import { parseArgs } from "node:util"

async function run() {
  const { values } = parseArgs({ options: { check: { type: "boolean" }, announce: { type: "boolean" } } })
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    return "Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY for the target database."
  }

  const { applyVersions, selectVersionStatus } = await import("@/versions/versionHelpers")
  return values.check ? selectVersionStatus() : applyVersions(values.announce ?? false)
}

try {
  const versionStatus = await run()
  if (typeof versionStatus === "string") {
    console.error(versionStatus)
    process.exitCode = 1
  } else {
    console.log(JSON.stringify(versionStatus, null, 2))
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "Version command failed.")
  process.exitCode = 1
}
