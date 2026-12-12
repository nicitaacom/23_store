import { spawn } from "node:child_process"
import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import path from "node:path"
import { promisify } from "node:util"
import { fileURLToPath, pathToFileURL } from "node:url"

import { readOrCreateStackEnv } from "./local-data-stack.mjs"

const execFileAsync = promisify(execFile)
const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..")
export const defaultStack = {
  root: repositoryRoot,
  project: "23-store-e2e",
  stackFile: path.join(repositoryRoot, "tests/utils/e2e/docker/runtime/stack.env"),
  supabasePort: 54321,
  redisPort: 8079,
}

export function composeArgs(stack) {
  return [
    "compose", "--project-name", stack.project, "--env-file", stack.stackFile,
    ...(stack.storage ? ["--profile", "storage"] : []),
    "-f", path.join(stack.root, "tests/utils/e2e/docker/docker-compose.yml"),
  ]
}

export function composeOptions(stack) {
  const rootlessSocket = process.env.XDG_RUNTIME_DIR && path.join(process.env.XDG_RUNTIME_DIR, "docker.sock")
  const dockerHost = process.env.DOCKER_HOST || (rootlessSocket && existsSync(rootlessSocket)
    ? `unix://${rootlessSocket}` : "unix:///var/run/docker.sock")
  if (!dockerHost.startsWith("unix://")) throw new Error("The disposable stack requires a local Docker socket")
  return {
    cwd: stack.root,
    env: {
      PATH: process.env.PATH,
      HOME: path.join(stack.root, ".home"),
      DOCKER_HOST: dockerHost,
      E2E_SUPABASE_PORT: String(stack.supabasePort),
      E2E_REDIS_PORT: String(stack.redisPort),
    },
  }
}
const dataServices = ["db", "auth", "rest", "gateway", "redis", "redis-http"]

function hasSupabase(environment) {
  return Boolean(environment.NEXT_PUBLIC_SUPABASE_URL && environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY && environment.SUPABASE_SECRET_KEY)
}

function hasRedis(environment) {
  return Boolean(environment.UPSTASH_REDIS_REST_URL && environment.UPSTASH_REDIS_REST_TOKEN)
}

async function waitForHttp(url, acceptStatus, headers) {
  const host = new URL(url).host
  let lastStatus = 0
  for (let attempt = 0; attempt < 90; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...(headers ? { headers } : {}),
        signal: AbortSignal.timeout(2000),
      })
      lastStatus = response.status
      await response.body?.cancel()
      if (acceptStatus(response.status)) return
    } catch {
      // The container is still starting.
      lastStatus = 0
    }
    await new Promise(resolve => setTimeout(resolve, 2000))
  }
  const detail = lastStatus ? `HTTP ${lastStatus}` : "no HTTP response"
  throw new Error(`No answer from ${host} (${detail})`)
}

function redact(detail, secrets) {
  return [secrets.POSTGRES_PASSWORD, secrets.JWT_SECRET, secrets.ANON_KEY, secrets.SERVICE_ROLE_KEY, secrets.REDIS_HTTP_TOKEN]
    .filter(Boolean)
    .reduce((text, secret) => text.split(secret).join("[redacted]"), detail)
}

export function psql(stack, sql) {
  return new Promise((resolve, reject) => {
    const child = spawn("docker", [
      ...composeArgs(stack), "exec", "-T", "db",
      "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1",
    ], composeOptions(stack))
    let stderr = ""
    child.stderr.on("data", chunk => {
      stderr += chunk.toString()
    })
    child.stdin.on("error", reject)
    child.on("error", reject)
    child.on("close", code => {
      if (code === 0) resolve()
      else reject(new Error(stderr.slice(-2000) || `psql exited ${code}`))
    })
    child.stdin.end(sql)
  })
}

function quoteLiteral(value) {
  return `'${String(value).replaceAll("'", "''")}'`
}

async function syncRolePasswords(stack, secrets) {
  await execFileAsync("docker", [
    ...composeArgs(stack), "exec", "-T", "db", "sh", "/docker-entrypoint-initdb.d/01-roles.sh",
  ], composeOptions(stack))
  const password = quoteLiteral(secrets.POSTGRES_PASSWORD)
  await psql(stack, `
    ALTER ROLE supabase_auth_admin WITH LOGIN PASSWORD ${password};
    ALTER ROLE authenticator WITH LOGIN PASSWORD ${password};
  `)
  await execFileAsync("docker", [...composeArgs(stack), "restart", "auth", "rest"], composeOptions(stack))
}

async function startCompose(stack) {
  const secrets = await readOrCreateStackEnv(stack.stackFile)
  try {
    await execFileAsync("docker", [...composeArgs(stack), "up", "-d", ...dataServices, ...(stack.storage ? ["storage"] : [])], composeOptions(stack))
    if (stack.project === defaultStack.project) await syncRolePasswords(stack, secrets)
  } catch (error) {
    const detail = redact(`${error.stderr ?? ""}\n${error.message ?? ""}`, secrets)
    throw new Error(`Docker data services did not start. ${detail.slice(0, 500)}`)
  }
  return secrets
}

export async function removeDisposableStack(stack) {
  if (!/^23-store-e2e-[a-f0-9]{12}$/.test(stack.project)) throw new Error("Expected an attempt-owned Docker project")
  await execFileAsync("docker", [...composeArgs(stack), "down", "--volumes"], composeOptions(stack))
  const { stdout } = await execFileAsync("docker", [
    "ps", "-aq", "--filter", `label=com.docker.compose.project=${stack.project}`,
  ], composeOptions(stack))
  if (stdout.trim()) throw new Error("Attempt-owned Docker containers remain")
}

export async function ensureDataServices(environment = process.env, stack = defaultStack) {
  const nextEnvironment = { ...environment }
  const needsSupabase = !hasSupabase(nextEnvironment)
  const needsRedis = !hasRedis(nextEnvironment)
  if (!needsSupabase && !needsRedis) return nextEnvironment

  const localSupabaseReady = Boolean(nextEnvironment.E2E_LOCAL_SUPABASE_URL && nextEnvironment.ANON_KEY && nextEnvironment.SERVICE_ROLE_KEY)
  const localRedisReady = Boolean(nextEnvironment.E2E_LOCAL_REDIS_URL && nextEnvironment.REDIS_HTTP_TOKEN)
  const secrets = (needsSupabase && !localSupabaseReady) || (needsRedis && !localRedisReady) ? await startCompose(stack) : null
  if (needsSupabase) {
    nextEnvironment.NEXT_PUBLIC_SUPABASE_URL = localSupabaseReady ? nextEnvironment.E2E_LOCAL_SUPABASE_URL : `http://127.0.0.1:${stack.supabasePort}`
    nextEnvironment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = localSupabaseReady ? nextEnvironment.ANON_KEY : secrets.ANON_KEY
    nextEnvironment.SUPABASE_SECRET_KEY = localSupabaseReady ? nextEnvironment.SERVICE_ROLE_KEY : secrets.SERVICE_ROLE_KEY
  }
  if (needsRedis) {
    nextEnvironment.UPSTASH_REDIS_REST_URL = localRedisReady ? nextEnvironment.E2E_LOCAL_REDIS_URL : `http://127.0.0.1:${stack.redisPort}`
    nextEnvironment.UPSTASH_REDIS_REST_TOKEN = localRedisReady ? nextEnvironment.REDIS_HTTP_TOKEN : secrets.REDIS_HTTP_TOKEN
  }
  // Hosted Auth answers /auth/v1/health with HTTP 401 unless the publishable key is sent.
  const supabaseHeaders = nextEnvironment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    ? { apikey: nextEnvironment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY }
    : undefined
  await waitForHttp(
    `${nextEnvironment.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "")}/auth/v1/health`,
    status => status >= 200 && status < 300,
    supabaseHeaders,
  )
  await waitForHttp(nextEnvironment.UPSTASH_REDIS_REST_URL, status => status < 500)
  if (stack.storage) await waitForHttp(
    `${nextEnvironment.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/status`, status => status === 200,
  )
  return nextEnvironment
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
if (isDirectRun) {
  ensureDataServices().then(environment => {
    console.log(JSON.stringify({
      supabaseHost: new URL(environment.NEXT_PUBLIC_SUPABASE_URL).host,
      redisHost: new URL(environment.UPSTASH_REDIS_REST_URL).host,
    }))
  }).catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
