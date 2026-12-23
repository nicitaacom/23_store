import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

import { getE2EConfig } from "./config.mjs"
import { SEMIANNUAL_CRON } from "../utils/e2e/weekly-schedule.mjs"

const removedWeeklyWorkflow = new URL("../../.github/workflows/cypress-weekly.yml", import.meta.url)
const workflowPath = new URL("../../.github/workflows/cypress-monthly.yml", import.meta.url)
const composePath = new URL("../utils/e2e/docker/docker-compose.yml", import.meta.url)
const readmePath = new URL("./dev_readme-cypress-weekly.md", import.meta.url)

test("GitHub Actions has exactly one Cypress schedule for January and July", async () => {
  await assert.rejects(readFile(removedWeeklyWorkflow))
  const workflow = await readFile(workflowPath, "utf8")
  const schedules = [...workflow.matchAll(/^\s*-\s*cron:\s*(.+)$/gm)].map(match => match[1])
  assert.deepEqual(schedules, [JSON.stringify(SEMIANNUAL_CRON)])
  assert.match(workflow, /github\.run_attempt == 1/)
  assert.match(workflow, /workflow_dispatch:/)
  assert.ok(workflow.includes(getE2EConfig({}).E2E_ARTIFACT_DIR))
  assert.match(workflow, /run-monthly-once/)
  assert.doesNotMatch(workflow, /pull_request:|push:/)

  const compose = await readFile(composePath, "utf8")
  assert.match(compose, /image: postgres:15-alpine/)
  assert.match(compose, /image: supabase\/gotrue:/)
  assert.match(compose, /image: redis:7-alpine/)
  assert.match(compose, /image: hiett\/serverless-redis-http:/)
  assert.doesNotMatch(compose, /^  clock:/m)
  assert.doesNotMatch(compose, /github/)

  const readme = await readFile(readmePath, "utf8")
  assert.match(readme, /03:23 UTC on January 5 and July 5/)
  assert.match(readme, /GitHub Actions/)
  assert.match(readme, /no push, PR, or deployment trigger/i)
  assert.match(readme, /run-monthly-once/)
  assert.doesNotMatch(readme, /GitHub Actions is not used/i)
})
