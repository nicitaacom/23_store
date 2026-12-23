import { spawn } from "node:child_process"
import { randomBytes } from "node:crypto"
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { assessOperationCoverage } from "./acceptance-coverage.mjs"
import { applyLocalSchema } from "./apply-local-schema.mjs"
import { ensureDataServices, psql, removeDisposableStack } from "./ensure-data-services.mjs"
import { readOrCreateStackEnv } from "./local-data-stack.mjs"
import { startLocalProvider } from "./local-provider.mjs"
import { snapshotSource } from "./source-snapshot.mjs"
import { supabaseApiKeyHeaders } from "./supabase-api-key-headers.mjs"
import { redactEvidence } from "./build-report.mjs"

import { getE2EConfig } from "../../e2e/config.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..")
const groups = {
  payments: "tests/e2e/real/payments.cy.ts",
  auth: "tests/e2e/real/auth.cy.ts",
  "products-crud": "tests/e2e/real/products-crud.cy.ts",
  "all-ai-req": "tests/e2e/real/all-ai-req.cy.ts",
  "support-chat": "tests/e2e/real/support-chat.cy.ts",
  backup: "tests/e2e/real/backup.cy.ts",
  storage: "tests/e2e/real/storage.cy.ts",
  responsiveness: "tests/e2e/legacy/responsiveness.cy.ts",
}
const scenarioCounts = {
  payments: 1, auth: 3, "products-crud": 3, "all-ai-req": 6,
  "support-chat": 1, backup: 2, storage: 2, responsiveness: 21,
}
const args = process.argv.slice(2)
const full = args.includes("--acceptance")
const requested = args.find(argument => argument.startsWith("--group="))?.slice("--group=".length)
const selected = requested === undefined ? Object.keys(groups) : requested.split(",")
if (args.some(argument => argument !== "--acceptance" && !argument.startsWith("--group="))
  || (full && requested !== undefined) || selected.some(group => !Object.hasOwn(groups, group))
  || new Set(selected).size !== selected.length) throw new Error("Invalid acceptance scope or local browser group")

const attempt = randomBytes(6).toString("hex")
const reportDirectory = path.resolve(root, getE2EConfig().E2E_ARTIFACT_DIR, "attempts", attempt)
const workDirectory = path.join(root, "tests/utils/.cache")
await mkdir(workDirectory, { recursive: true })
const buildDirectory = await mkdtemp(path.join(workDirectory, "acceptance-"))
const accountsFile = path.join(buildDirectory, ".cache/accounts.json")
const stack = {
  root: buildDirectory,
  project: `23-store-e2e-${attempt}`,
  stackFile: path.join(buildDirectory, ".cache/stack.env"),
  supabasePort: 55421,
  redisPort: 18079,
  storage: true,
}
const password = `E2e${randomBytes(6).toString("hex")}A9`
const testEnvironment = {
  PATH: process.env.PATH,
  HOME: path.join(buildDirectory, ".home"),
  TMPDIR: path.join(buildDirectory, ".cache"),
  XDG_CONFIG_HOME: path.join(buildDirectory, ".home"),
  XDG_CACHE_HOME: path.join(buildDirectory, ".cache"),
  CYPRESS_CACHE_FOLDER: path.join(root, "tests/utils/.cache/Cypress"),
  PLAYWRIGHT_BROWSERS_PATH: path.join(root, "tests/utils/.cache/ms-playwright"),
  LANG: "C.UTF-8",
  CI: "1",
  NEXT_TELEMETRY_DISABLED: "1",
}
const results = {}
const redactions = new Set([password, buildDirectory])
let provider
let source
let stackStarted = false
let browserResults = { specs: [] }
let browserRequests = []
let inventory
let reviews
let cancelled = false
const blockers = []
const children = new Set()
function start(command, args, environment, name) {
  const child = spawn(command, args, {
    cwd: buildDirectory, env: environment, detached: true, stdio: ["ignore", "pipe", "pipe"],
  })
  children.add(child)
  let output = ""
  child.stdout.on("data", chunk => { output += chunk.toString() })
  child.stderr.on("data", chunk => { output += chunk.toString() })
  const finished = new Promise(resolve => {
    child.once("error", error => { output += error.message })
    child.once("close", async (code, signal) => {
      children.delete(child)
      for (const secret of redactions) output = output.replaceAll(secret, "[redacted]")
      try {
        await writeFile(path.join(reportDirectory, `${name}.log`), redactEvidence(output))
        resolve({ code, signal })
      } catch {
        resolve({ code: null, signal, logMissing: true })
      }
    })
  })
  return { child, finished }
}

async function check(name, command, args, environment) {
  if (cancelled) throw new Error("Acceptance attempt was canceled")
  console.log(`[${attempt}] ${name}`)
  results[name] = await start(command, args, environment, name).finished
  return results[name].code === 0
}

function stopChildren() {
  for (const child of children) {
    if (!child.pid) continue
    try {
      process.kill(-child.pid, "SIGTERM")
    } catch (error) {
      if (error.code !== "ESRCH") throw error
    }
  }
}

async function waitForHttp(server) {
  for (let retry = 0; retry < 60 && server.exitCode === null; retry += 1) {
    try {
      const response = await fetch("http://127.0.0.1:3023/en", { signal: AbortSignal.timeout(2000) })
      await response.body?.cancel()
      if (response.ok) return
    } catch {
      // The production server is still starting.
    }
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
  throw new Error("The production server failed its home page check")
}

async function createAuthUser(environment, email, username) {
  const response = await fetch(`${environment.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: {
      ...supabaseApiKeyHeaders(environment.SUPABASE_SECRET_KEY),
      "content-type": "application/json",
    },
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { username } }),
  })
  const body = await response.json()
  if (!response.ok || typeof body.id !== "string" || !body.id) throw new Error(`Auth user ${email} was not created (${response.status})`)
  return body.id
}

function quote(value) {
  return `'${String(value).replaceAll("'", "''")}'`
}

await mkdir(reportDirectory, { recursive: true })
function cancel() {
  cancelled = true
  stopChildren()
}
process.once("SIGINT", cancel)
process.once("SIGTERM", cancel)
let next
try {
  source = await snapshotSource(root, buildDirectory)
  await writeFile(path.join(reportDirectory, "source.json"), JSON.stringify(source, null, 2))
  await writeFile(path.join(reportDirectory, "scenario-catalog.json"), JSON.stringify({
    attempt, fingerprint: source.fingerprint,
    groups: selected.map(group => ({ group, spec: groups[group], scenarios: scenarioCounts[group] })),
  }, null, 2))
  await mkdir(testEnvironment.HOME, { recursive: true })
  await mkdir(testEnvironment.TMPDIR, { recursive: true })
  const node = process.execPath
  await symlink(testEnvironment.PLAYWRIGHT_BROWSERS_PATH, path.join(testEnvironment.TMPDIR, "ms-playwright"), "dir")
  const inventoryEnv = {
    ...testEnvironment, E2E_ARTIFACT_DIR: reportDirectory, E2E_SOURCE_REVISION: source.revision,
  }
  if (await check("inventory", node, ["tests/utils/e2e/inventory-requests.mjs"], inventoryEnv)) {
    inventory = JSON.parse(await readFile(path.join(reportDirectory, "request-inventory.json"), "utf8"))
  }

  console.log(`[${attempt}] local data services and production build`)
  stackStarted = true
  const environment = await ensureDataServices({}, stack)
  for (const key of ["SUPABASE_SECRET_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "UPSTASH_REDIS_REST_TOKEN"]) {
    redactions.add(environment[key])
  }
  await applyLocalSchema(stack)
  provider = await startLocalProvider(0)
  const providerPort = provider.address().port
  const stamp = Date.now().toString(36)
  const accountPlan = [
    ["admin", `e2e-admin-${stamp}@example.test`, "e2eadmin"],
    ["owner", `e2e-owner-${stamp}@example.test`, "e2eowner"],
    ["support", `e2e-support-${stamp}@example.test`, "e2esupport"],
  ]
  const accounts = {}
  for (const [role, email, username] of accountPlan) {
    accounts[role] = { id: await createAuthUser(environment, email, username), email, password, username, role }
  }
  const admin = accounts.admin
  const owner = accounts.owner
  const support = accounts.support
  await psql(stack, `
  INSERT INTO public."23_users" (id, username, email, roles, email_confirmed_at, providers)
  VALUES
    (${quote(admin.id)}::uuid, ${quote(admin.username)}, ${quote(admin.email)}, ARRAY['ADMIN','USER'], NOW(), ARRAY['credentials']),
    (${quote(owner.id)}::uuid, ${quote(owner.username)}, ${quote(owner.email)}, ARRAY['USER'], NOW(), ARRAY['credentials']),
    (${quote(support.id)}::uuid, ${quote(support.username)}, ${quote(support.email)}, ARRAY['SUPPORT','USER'], NOW(), ARRAY['credentials']);
  INSERT INTO public."23_users_cart" (id) VALUES
    (${quote(admin.id)}::uuid),
    (${quote(owner.id)}::uuid),
    (${quote(support.id)}::uuid);
  INSERT INTO public."23_products" (price_id, id, translations, price, img_url, on_stock, owner_id, variants)
  VALUES (
    'price_e2e_local',
    'prod_e2e_local',
    '{"fi":{"title":"E2E local product","description":"Local catalog item"},"en":{"title":"E2E local product","description":"Local catalog item"}}'::jsonb,
    12.5,
    ARRAY['https://example.com/e2e-product.png']::varchar[],
    4,
    ${quote(owner.id)}::uuid,
    '[{"id":"local-variant","group_id":"local-group","label":"Standard","price":12.5,"quantity":4,"image_url":null,"options":{}}]'::jsonb
  );
  `)
  await writeFile(accountsFile, JSON.stringify(accounts), { mode: 0o600 })
  const websiteEnvironment = {
    ...testEnvironment,
    NODE_ENV: "production",
    NODE_OPTIONS: `--require=${path.join(buildDirectory, "tests/utils/e2e/local-network-only.cjs")}`,
    NEXT_PUBLIC_E2E: "true",
    NEXT_PUBLIC_PRODUCTION_URL: "http://127.0.0.1:3023",
    NEXT_PUBLIC_SUPABASE_URL: environment.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_SECRET_KEY: environment.SUPABASE_SECRET_KEY,
    UPSTASH_REDIS_REST_URL: environment.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: environment.UPSTASH_REDIS_REST_TOKEN,
    OPENAI_API_KEY: "e2e-local-key",
    RESEND_SECRET: "re_e2e_local",
    OPENAI_BASE_URL: `http://127.0.0.1:${providerPort}/v1`,
    E2E_STRIPE_PORT: String(providerPort),
    STRIPE_SECRET_KEY: "sk_test_e2e_local",
    DEVICE_ID_ENCRYPTION_KEY: "c1c47798479b34c3848fe8e89362e2e27bd2a3e6093db4b07799b6831241db45",
    PUSHER_APP_ID: "1",
    NEXT_PUBLIC_PUSHER_APP_KEY: "e2e",
    PUSHER_SECRET: "e2e",
    NEXT_PUBLIC_SUPPORT_EMAIL: "support@example.test",
    NEXT_PUBLIC_TELEGRAM_URL: "https://t.me/example",
  }

  const nextBin = "node_modules/next/dist/bin/next"
  if (!await check("production-build", node, [nextBin, "build", "--webpack"], websiteEnvironment)) {
    throw new Error("Production build failed")
  }
  if (full) await check("type-check", node, ["node_modules/typescript/bin/tsc", "-p", "tsconfig.json", "--noEmit"], testEnvironment)
  next = start(node, [nextBin, "start", "-p", "3023", "--hostname", "127.0.0.1"], websiteEnvironment, "website")
  await waitForHttp(next.child)
  const specs = selected.map(group => groups[group])
  const stackSecrets = await readOrCreateStackEnv(stack.stackFile)
  redactions.add(stackSecrets.JWT_SECRET)
  await check("browser", node, [
    "node_modules/cypress/bin/cypress", "run", "--browser", "electron",
    "--config-file", "tests/e2e/cypress.real.config.ts", "--spec", specs.join(","),
  ], {
    ...testEnvironment,
    NEXT_PUBLIC_SUPABASE_URL: environment.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SECRET_KEY: environment.SUPABASE_SECRET_KEY,
    E2E_ACCOUNTS_FILE: accountsFile,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    E2E_LOCAL_JWT_SECRET: stackSecrets.JWT_SECRET,
    E2E_PROVIDER_PORT: String(providerPort),
    E2E_ARTIFACT_DIR: reportDirectory,
  })
  const journalResponse = await fetch(`http://127.0.0.1:${providerPort}/journal`)
  const journal = await journalResponse.json()
  await writeFile(path.join(reportDirectory, "controlled-provider.json"), JSON.stringify(journal, null, 2))
  if (journal.some(event => event.result === "unexpected")) blockers.push("An unregistered controlled provider call occurred")
  browserResults = JSON.parse(await readFile(path.join(reportDirectory, "browser-results.json"), "utf8"))
  browserRequests = (await readFile(path.join(reportDirectory, "browser-requests.jsonl"), "utf8")).trim()
    .split("\n").filter(Boolean).map(JSON.parse)
} catch (error) {
  blockers.push(redactEvidence(error.message))
} finally {
  stopChildren()
  await next?.finished
  if (provider) await new Promise(resolve => provider.close(resolve))
  if (stackStarted) {
    try {
      await removeDisposableStack(stack)
      results.cleanup = { code: 0 }
    } catch {
      results.cleanup = { code: 1 }
      blockers.push(`Docker cleanup failed for ${stack.project}`)
    }
  }
  if (full && source && !cancelled) {
    try {
      reviews = await readFile(path.join(buildDirectory, "tests/e2e/coverage/operation-reviews.json"), "utf8")
        .then(JSON.parse, error => { if (error.code !== "ENOENT") throw error })
      const qualityChecks = {
        "test-commit-naming": ["--test", "tests/lint/validate-commit-naming.test.mjs"],
        "test-eslint-rules": ["--test", "tests/lint/*.test.js"],
        "test-e2e-infra": ["--test", "tests/e2e/*.test.mjs"],
        "test-unit": ["node_modules/vitest/vitest.mjs", "run", "--config", "tests/utils/vitest.config.ts", "--project=unit"],
        "test-storage-cli": ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "--import", "./tests/utils/alias-hook.mjs", "--test", "tests/utils/storage/*.test.mjs"],
        "test-storybook": ["node_modules/vitest/vitest.mjs", "run", "--config", "tests/utils/vitest.config.ts", "--project=storybook"],
        lint: ["node_modules/eslint/bin/eslint.js", "."],
      }
      for (const [name, commandArgs] of Object.entries(qualityChecks)) {
        await check(name, process.execPath, commandArgs, { ...testEnvironment, E2E_SOURCE_REVISION: source.revision })
      }
    } catch (error) {
      blockers.push(redactEvidence(error.message))
    }
  }
  if (results.cleanup?.code !== 1) await rm(buildDirectory, { recursive: true, force: true })
}

const expectedSpecs = selected.map(group => groups[group])
const missingSpecs = expectedSpecs.filter(expected => !browserResults.specs.some(spec => spec.path === expected))
const scenarios = browserResults.specs.flatMap(spec => spec.tests)
const expectedScenarios = selected.reduce((total, group) => total + scenarioCounts[group], 0)
const junit = (await readdir(reportDirectory)).filter(file => /^junit-.*\.xml$/.test(file))
if (junit.length !== expectedSpecs.length) blockers.push("The attempt lacks a JUnit report for each selected spec")
if (browserRequests.length !== expectedScenarios) blockers.push("Browser request traces are missing scenarios")
const unhandledBrowserRequests = browserRequests.flatMap(scenario => scenario.requests)
  .filter(request => request.status === null || request.status >= 400)
if (unhandledBrowserRequests.length) blockers.push(`${unhandledBrowserRequests.length} browser requests failed or ended without a response`)
const passed = scenarios.filter(scenario => scenario.state === "passed").length
if (missingSpecs.length) blockers.push(`Missing browser results for ${missingSpecs.join(", ")}`)
if (scenarios.length !== expectedScenarios || passed !== scenarios.length) blockers.push("Browser tests were missing, failed, skipped or canceled")
if (browserResults.specs.some(spec => !spec.tests.length || !spec.video || !expectedSpecs.includes(spec.path))
  || new Set(browserResults.specs.map(spec => spec.path)).size !== browserResults.specs.length) blockers.push("Browser results are missing tests or video")
for (const [name, result] of Object.entries(results)) {
  if (result.code !== 0) blockers.push(`${name} did not complete successfully`)
}

if (cancelled) blockers.push("The acceptance attempt was canceled")
const featureStatus = blockers.length ? "FAILED" : "PASSED"
const operationCoverage = assessOperationCoverage({
  inventory, source, attempt, reviews,
  passedScenarios: new Set(scenarios.filter(scenario => scenario.state === "passed")
    .map(scenario => scenario.title.join(" > "))),
})
if (full) {
  if (source?.dirty !== false) blockers.push("The tested source was missing or dirty")
  blockers.push(...operationCoverage.blockers)
  blockers.push("Authorized external sandbox verification is incomplete")
}
const summary = {
  attempt,
  scope: full ? "repository-acceptance" : "local-browser-groups",
  status: full ? (featureStatus === "PASSED" ? "INCOMPLETE" : "FAILED") : featureStatus,
  source: source && { revision: source.revision, dirty: source.dirty, fingerprint: source.fingerprint },
  providers: { data: "local Postgres, GoTrue, PostgREST, Supabase Storage and Redis", stripe: "controlled", openai: "controlled" },
  groups: selected,
  scenarioCounts: {
    expected: expectedScenarios, observed: scenarios.length, passed,
    failed: scenarios.filter(scenario => scenario.state === "failed").length,
    skipped: scenarios.filter(scenario => ["pending", "skipped"].includes(scenario.state)).length,
  },
  unhandledBrowserRequests: unhandledBrowserRequests.length,
  operationCounts: { requests: inventory?.operationCount ?? 0, async: inventory?.asyncExpressionCount ?? 0, ...operationCoverage.counts },
  results,
  blockers,
  evidenceDirectory: path.relative(root, reportDirectory),
}
await writeFile(path.join(reportDirectory, "acceptance.json"), JSON.stringify(summary, null, 2))
console.log(JSON.stringify(summary, null, 2))
process.exitCode = Number(summary.status !== "PASSED")
