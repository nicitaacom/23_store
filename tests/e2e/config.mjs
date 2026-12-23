// The runner passes per-run values to child processes. Blank settings use these defaults.
export function getE2EConfig(environment = process.env) {
  return {
    E2E_SUITE: environment.E2E_SUITE || "legacy",
    E2E_BASE_URL: environment.E2E_BASE_URL || undefined,
    E2E_RUN_ID: environment.E2E_RUN_ID || undefined,
    E2E_SEED: environment.E2E_SEED || undefined,
    E2E_TEST_EMAIL_DOMAIN: environment.E2E_TEST_EMAIL_DOMAIN || undefined,
    E2E_BROWSER: environment.E2E_BROWSER || "chrome",
    E2E_ARTIFACT_DIR: environment.E2E_ARTIFACT_DIR || "tests/e2e/artifacts",
  }
}
