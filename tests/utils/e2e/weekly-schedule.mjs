import { readdir, rm, stat } from "node:fs/promises"
import path from "node:path"

export const SEMIANNUAL_CRON = "23 3 5 1,7 *"
export const RUN_TIMEOUT_MS = 60 * 60 * 1000
export const ARTIFACT_KEEP_MS = 14 * 24 * 60 * 60 * 1000
const KEPT_FILE_NAMES = new Set(["monthly-window.json"])

// UTC months are zero-based. The 5th follows the store's billing reset on the 4th.
function runDate(year, month) {
  return new Date(Date.UTC(year, month, 5, 3, 23))
}

export function isScheduledRunMinute(now) {
  const month = now.getUTCMonth()
  if (month !== 0 && month !== 6) return false
  const elapsed = now.getTime() - runDate(now.getUTCFullYear(), month).getTime()
  return elapsed >= 0 && elapsed < 60_000
}

export function nextScheduledRun(now) {
  const year = now.getUTCFullYear()
  const january = runDate(year, 0)
  if (now < january) return january
  const july = runDate(year, 6)
  return now < july ? july : runDate(year + 1, 0)
}

export function decideScheduledRun({ now, lockStartedAt = null, lastWindowId = null }) {
  if (!isScheduledRunMinute(now)) return { action: "wait" }
  const windowId = now.toISOString().slice(0, 7)
  if (lastWindowId === windowId) return { action: "skip", reason: "already-fired", windowId }
  if (lockStartedAt != null && now.getTime() - lockStartedAt < RUN_TIMEOUT_MS) {
    return { action: "skip", reason: "in-progress", windowId }
  }
  return { action: "run", windowId }
}

export async function pruneOldFiles(directory, nowMs, keepMs = ARTIFACT_KEEP_MS) {
  let removed = 0
  let entries = []
  try {
    entries = await readdir(directory, { withFileTypes: true })
  } catch {
    return 0
  }
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      removed += await pruneOldFiles(fullPath, nowMs, keepMs)
      continue
    }
    if (KEPT_FILE_NAMES.has(entry.name)) continue
    const info = await stat(fullPath)
    if (nowMs - info.mtimeMs > keepMs) {
      await rm(fullPath)
      removed += 1
    }
  }
  return removed
}
