import assert from "node:assert/strict"
import test from "node:test"

import { getE2EConfig } from "./config.mjs"

test("empty runner settings use the local defaults without selecting a host or account", () => {
  const defaults = {
    E2E_SUITE: "legacy",
    E2E_BASE_URL: undefined,
    E2E_RUN_ID: undefined,
    E2E_SEED: undefined,
    E2E_TEST_EMAIL_DOMAIN: undefined,
    E2E_BROWSER: "chrome",
    E2E_ARTIFACT_DIR: "tests/e2e/artifacts",
  }
  assert.deepEqual(getE2EConfig({}), defaults)
  assert.deepEqual(getE2EConfig(Object.fromEntries(Object.keys(defaults).map(name => [name, ""]))), defaults)
})

test("runner settings override defaults without including private keys", () => {
  const run = {
    E2E_SUITE: "replay",
    E2E_BASE_URL: "http://localhost:3023",
    E2E_RUN_ID: "sample",
    E2E_SEED: "0",
    E2E_TEST_EMAIL_DOMAIN: "example.test",
    E2E_BROWSER: "firefox",
    E2E_ARTIFACT_DIR: "tests/e2e/artifacts/single",
  }
  assert.deepEqual(getE2EConfig({ ...run, E2E_TEST_PASSWORD: "unused" }), run)
})
