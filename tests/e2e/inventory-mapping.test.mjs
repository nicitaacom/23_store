import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")

test("inventory discovers typed asynchronous work and reports review gaps", async () => {
  const cacheDirectory = path.join(repositoryRoot, ".cache")
  await mkdir(cacheDirectory, { recursive: true })
  const artifactDirectory = await mkdtemp(path.join(cacheDirectory, "inventory-"))
  try {
    const result = spawnSync(process.execPath, ["tests/utils/e2e/inventory-requests.mjs"], {
      cwd: repositoryRoot,
      env: { PATH: "/usr/bin:/bin", E2E_ARTIFACT_DIR: artifactDirectory, E2E_SOURCE_REVISION: process.env.E2E_SOURCE_REVISION },
      encoding: "utf8",
      timeout: 120000,
    })
    assert.equal(result.status, 0, result.stderr || result.stdout)
    const inventory = JSON.parse(await readFile(path.join(artifactDirectory, "request-inventory.json"), "utf8"))
    assert.ok(inventory.operationCount > 0)
    assert.ok(inventory.asyncExpressionCount > 0)
    assert.equal(inventory.unmappedCount, inventory.operations.filter(operation => !operation.mapping).length)
    assert.equal(inventory.unmappedAsyncCount, inventory.asyncExpressions.filter(operation => !operation.mapping).length)
    assert.ok(inventory.operations.some(operation => operation.route === "/:locale/auth/callback/credentials"))
    assert.ok(inventory.asyncExpressions.some(operation => operation.typeEvidence === "promise-returning-call"
      && operation.executionForm === "unawaited"))
    assert.ok(inventory.asyncExpressions.some(operation => operation.typeEvidence === "lazy-query-builder"))
  } finally {
    await rm(artifactDirectory, { recursive: true, force: true })
  }
})
