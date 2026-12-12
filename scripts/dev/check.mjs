import { readFileSync } from "node:fs"
import { parseEnv } from "node:util"

import { checkDeveloper } from "./prompt.mjs"

function getDeveloper() {
  try {
    const local = parseEnv(readFileSync(".env.local", "utf8"))
    if (local.NEXT_PUBLIC_DEVELOPER?.trim()) return local.NEXT_PUBLIC_DEVELOPER
  } catch (error) {
    if (error.code !== "ENOENT") throw error
  }
  return process.env.NEXT_PUBLIC_DEVELOPER
}

if (!(await checkDeveloper(getDeveloper(), process.stdin, process.stdout))) {
  console.error("jokik stays closed. The development server did not start.")
  process.exitCode = 1
}
