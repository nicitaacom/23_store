import assert from "node:assert/strict"
import { mkdtemp, stat, utimes, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import test from "node:test"

import { readOrCreateStackEnv, signRoleJwt } from "../utils/e2e/local-data-stack.mjs"
import {
  ARTIFACT_KEEP_MS,
  decideScheduledRun,
  nextScheduledRun,
  pruneOldFiles,
  RUN_TIMEOUT_MS,
  SEMIANNUAL_CRON,
} from "../utils/e2e/weekly-schedule.mjs"

test("only January 5 and July 5 at 03:23 UTC can start a scheduled run", () => {
  assert.equal(SEMIANNUAL_CRON, "23 3 5 1,7 *")
  assert.equal(RUN_TIMEOUT_MS, 60 * 60 * 1000)
  assert.equal(ARTIFACT_KEEP_MS, 14 * 24 * 60 * 60 * 1000)
  const starts = []
  for (let day = Date.UTC(2028, 0, 1, 3, 23); day < Date.UTC(2029, 0, 1); day += 86_400_000) {
    const now = new Date(day)
    if (decideScheduledRun({ now }).action === "run") starts.push(now.toISOString())
  }
  assert.deepEqual(starts, ["2028-01-05T03:23:00.000Z", "2028-07-05T03:23:00.000Z"])
  for (const start of starts) {
    const time = Date.parse(start)
    assert.equal(decideScheduledRun({ now: new Date(time - 1) }).action, "wait")
    assert.equal(decideScheduledRun({ now: new Date(time + 59_999) }).action, "run")
    assert.equal(decideScheduledRun({ now: new Date(time + 60_000) }).action, "wait")
  }
})

test("the next scheduled run advances across both half years and the UTC year boundary", () => {
  const january = "2027-01-05T03:23:00.000Z"
  const july = "2027-07-05T03:23:00.000Z"
  assert.equal(nextScheduledRun(new Date("2026-12-31T23:00:00Z")).toISOString(), january)
  assert.equal(nextScheduledRun(new Date("2027-01-05T03:22:59Z")).toISOString(), january)
  assert.equal(nextScheduledRun(new Date(january)).toISOString(), july)
  assert.equal(nextScheduledRun(new Date("2027-04-05T03:23:00Z")).toISOString(), july)
  assert.equal(nextScheduledRun(new Date(july)).toISOString(), "2028-01-05T03:23:00.000Z")
})

test("a second start in the same window does not repeat the suite", () => {
  const now = new Date("2027-07-05T03:23:10Z")
  assert.equal(decideScheduledRun({ now }).action, "run")
  assert.deepEqual(decideScheduledRun({ now, lastWindowId: "2027-07" }), {
    action: "skip",
    reason: "already-fired",
    windowId: "2027-07",
  })
  assert.equal(decideScheduledRun({ now, lockStartedAt: now.getTime() - 60_000 }).action, "skip")
  assert.equal(decideScheduledRun({ now, lockStartedAt: now.getTime() - RUN_TIMEOUT_MS - 1 }).action, "run")
  assert.equal(decideScheduledRun({ now: new Date("2026-10-22T12:00:00Z") }).action, "wait")
})

test("files older than 14 days are removed and the window record stays", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "monthly-prune-"))
  const oldFile = path.join(directory, "old.json")
  const keptFile = path.join(directory, "monthly-window.json")
  await writeFile(oldFile, "{}\n")
  await writeFile(keptFile, "{}\n")
  const oldSeconds = Math.floor((Date.now() - ARTIFACT_KEEP_MS - 86_400_000) / 1000)
  await utimes(oldFile, oldSeconds, oldSeconds)
  await utimes(keptFile, oldSeconds, oldSeconds)
  assert.equal(await pruneOldFiles(directory, Date.now()), 1)
  await assert.rejects(stat(oldFile))
  await stat(keptFile)
})

test("stack secrets keep the same password on the next read", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "monthly-stack-"))
  const filePath = path.join(directory, "stack.env")
  const created = await readOrCreateStackEnv(filePath)
  const reread = await readOrCreateStackEnv(filePath)
  assert.equal(reread.POSTGRES_PASSWORD, created.POSTGRES_PASSWORD)
  assert.equal(reread.ANON_KEY, created.ANON_KEY)
  const payload = JSON.parse(Buffer.from(signRoleJwt("service_role", "secret", 1_700_000_000).split(".")[1], "base64url").toString())
  assert.equal(payload.role, "service_role")
  assert.equal(created.ANON_KEY.split(".").length, 3)
})
