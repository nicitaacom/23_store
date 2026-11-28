import { spawn } from "node:child_process"
import { randomBytes } from "node:crypto"
import { cpSync, mkdtempSync, rmSync, symlinkSync } from "node:fs"
import { mkdir, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { applyLocalSchema } from "./apply-local-schema.mjs"
import { ensureDataServices } from "./ensure-data-services.mjs"
import { startLocalProvider } from "./local-provider.mjs"
import { supabaseApiKeyHeaders } from "./supabase-api-key-headers.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const groups = {
  payments: "cypress/real/payments.cy.ts",
  auth: "cypress/real/auth.cy.ts",
  "products-crud": "cypress/real/products-crud.cy.ts",
  "all-ai-req": "cypress/real/all-ai-req.cy.ts",
  "support-chat": "cypress/real/support-chat.cy.ts",
  backup: "cypress/real/backup.cy.ts",
  responsiveness: "cypress/e2e/responsiveness.cy.ts",
}

const requested = process.argv.find(argument => argument.startsWith("--group="))?.split("=")[1]
const selected = requested ? requested.split(",") : Object.keys(groups)
const unknown = selected.filter(group => !groups[group])
if (unknown.length) throw new Error(`Unknown E2E group ${unknown.join(", ")}`)

const password = `E2e${randomBytes(6).toString("hex")}A9`
const accountsFile = path.join(root, "docker/e2e-weekly/runtime/accounts.json")
const children = new Set()

function spawnChild(command, args, env, cwd) {
  const child = spawn(command, args, { cwd, env, detached: true, stdio: ["ignore", "pipe", "pipe"] })
  children.add(child)
  child.stdout.on("data", chunk => process.stdout.write(chunk))
  child.stderr.on("data", chunk => process.stderr.write(chunk))
  return child
}

function stopChildren() {
  for (const child of children) {
    try {
      process.kill(-child.pid, "SIGTERM")
    } catch {
      child.kill("SIGTERM")
    }
  }
}

async function waitForHttp(url) {
  for (let attempt = 0; attempt < 90; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(3000) })
      await response.body?.cancel()
      if (response.status < 500) return
    } catch {
      // The server is still starting.
    }
    await new Promise(resolve => setTimeout(resolve, 2000))
  }
  throw new Error(`No answer from ${url}`)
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
  if (!response.ok) throw new Error(`Auth user ${email} was not created (${response.status})`)
  return body.id
}

function psql(sql) {
  return new Promise((resolve, reject) => {
    const child = spawn("docker", [
      "compose",
      "--project-name", "23-store-e2e",
      "--env-file", path.join(root, "docker/e2e-weekly/runtime/stack.env"),
      "-f", path.join(root, "docker/e2e-weekly/docker-compose.yml"),
      "exec", "-T", "db",
      "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1",
    ], { cwd: root })
    let stderr = ""
    child.stderr.on("data", chunk => {
      stderr += chunk.toString()
    })
    child.on("close", code => {
      if (code === 0) resolve()
      else reject(new Error(stderr.slice(-2000) || `psql exited ${code}`))
    })
    child.stdin.end(sql)
  })
}

function quote(value) {
  return `'${String(value).replaceAll("'", "''")}'`
}

function copyBuild() {
  const buildDirectory = mkdtempSync(path.join(os.tmpdir(), "23-store-e2e-"))
  const excluded = new Set([".git", "node_modules", ".next", "artifacts", "e2e-results"])
  cpSync(root, buildDirectory, {
    recursive: true,
    filter(source) {
      const relative = path.relative(root, source)
      if (!relative) return true
      const parts = relative.split(path.sep)
      if (parts.some(part => part.startsWith(".env") || excluded.has(part))) return false
      if (relative.startsWith(`docker${path.sep}e2e-weekly${path.sep}runtime`)) return false
      return true
    },
  })
  symlinkSync(path.join(root, "node_modules"), path.join(buildDirectory, "node_modules"), "dir")
  return buildDirectory
}

const environment = await ensureDataServices({
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: "",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
  SUPABASE_SECRET_KEY: "",
  UPSTASH_REDIS_REST_URL: "",
  UPSTASH_REDIS_REST_TOKEN: "",
})
await applyLocalSchema()
const provider = await startLocalProvider()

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
await psql(`
INSERT INTO public."23_users" (id, username, email, roles, email_confirmed_at, providers)
VALUES
  (${quote(admin.id)}::uuid, ${quote(admin.username)}, ${quote(admin.email)}, ARRAY['ADMIN','USER'], NOW(), ARRAY['credentials']),
  (${quote(owner.id)}::uuid, ${quote(owner.username)}, ${quote(owner.email)}, ARRAY['USER'], NOW(), ARRAY['credentials']),
  (${quote(support.id)}::uuid, ${quote(support.username)}, ${quote(support.email)}, ARRAY['SUPPORT','USER'], NOW(), ARRAY['credentials']);
INSERT INTO public."23_users_cart" (id) VALUES
  (${quote(admin.id)}::uuid),
  (${quote(owner.id)}::uuid),
  (${quote(support.id)}::uuid);
INSERT INTO public."23_products" (price_id, id, translations, price, img_url, on_stock, owner_id)
VALUES (
  'price_e2e_local',
  'prod_e2e_local',
  '{"fi":{"title":"E2E local product","description":"Local catalog item"},"en":{"title":"E2E local product","description":"Local catalog item"}}'::jsonb,
  12.5,
  ARRAY['https://example.com/e2e-product.png']::varchar[],
  4,
  ${quote(owner.id)}::uuid
);
`)
await mkdir(path.dirname(accountsFile), { recursive: true })
await writeFile(accountsFile, JSON.stringify(accounts), { mode: 0o600 })

const buildDirectory = copyBuild()
const appEnvironment = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  TMPDIR: process.env.TMPDIR,
  LANG: process.env.LANG || "C.UTF-8",
  NODE_ENV: "development",
  NEXT_PUBLIC_E2E: "true",
  NEXT_PUBLIC_PRODUCTION_URL: "http://127.0.0.1:3023",
  NEXT_PUBLIC_SUPABASE_URL: environment.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_SECRET_KEY: environment.SUPABASE_SECRET_KEY,
  UPSTASH_REDIS_REST_URL: environment.UPSTASH_REDIS_REST_URL,
  UPSTASH_REDIS_REST_TOKEN: environment.UPSTASH_REDIS_REST_TOKEN,
  OPENAI_API_KEY: "e2e-local-key",
  OPENAI_BASE_URL: "http://127.0.0.1:54329/v1",
  NEXT_STRIPE_SECRET_KEY: "sk_test_e2e_local",
  STORAGE_PROVIDER: "supabase",
  DEVICE_ID_ENCRYPTION_KEY: "c1c47798479b34c3848fe8e89362e2e27bd2a3e6093db4b07799b6831241db45",
  PUSHER_APP_ID: "1",
  NEXT_PUBLIC_PUSHER_APP_KEY: "e2e",
  PUSHER_SECRET: "e2e",
  NEXT_PUBLIC_SUPPORT_EMAIL: "support@example.test",
  NEXT_PUBLIC_TELEGRAM_URL: "https://t.me/example",
}
const nextBin = path.join(buildDirectory, "node_modules/next/dist/bin/next")
const next = spawnChild(process.execPath, [nextBin, "dev", "--webpack", "-p", "3023", "--hostname", "127.0.0.1"], appEnvironment, buildDirectory)

let exitCode = 1
try {
  await waitForHttp("http://127.0.0.1:3023/en")
  for (const route of ["/en/search?query=mobile", "/en/popular-products", "/en/payment?status=canceled", "/en/products/prod_e2e_local/manage", "/en/support"]) {
    await waitForHttp(`http://127.0.0.1:3023${route}`)
  }
  const spec = selected.map(group => groups[group]).join(",")
  const cypress = spawnChild(process.execPath, [
    path.join(root, "node_modules/cypress/bin/cypress"),
    "run",
    "--browser", "electron",
    "--config-file", "cypress.real.config.ts",
    "--spec", spec,
  ], {
    ...appEnvironment,
    E2E_ACCOUNTS_FILE: accountsFile,
  }, root)
  exitCode = await new Promise(resolve => cypress.once("exit", resolve))
} finally {
  provider.close()
  stopChildren()
  await new Promise(resolve => next.once("exit", resolve))
  rmSync(buildDirectory, { recursive: true, force: true })
}

process.exit(exitCode ?? 1)
