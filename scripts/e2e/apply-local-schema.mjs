import { spawn } from "node:child_process"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const composeFile = path.join(repositoryRoot, "docker/e2e-weekly/docker-compose.yml")
const stackFile = path.join(repositoryRoot, "docker/e2e-weekly/runtime/stack.env")
const schemaDirectory = path.join(repositoryRoot, "scripts/versions/sql")

const localSchemaFiles = ["shared-utm.sql", "0.1.1/tables.sql", "0.1.1/functions.sql"]

const dropPublicTables = `
DROP TABLE IF EXISTS public."23_version_email_deliveries";
DROP TABLE IF EXISTS public."23_versions";
DROP TABLE IF EXISTS public."23_messages" CASCADE;
DROP TABLE IF EXISTS public."23_tickets" CASCADE;
DROP TABLE IF EXISTS public."23_personalized_designs" CASCADE;
DROP TABLE IF EXISTS public."23_ai_price_proposals" CASCADE;
DROP TABLE IF EXISTS public."23_ai_price_runs" CASCADE;
DROP TABLE IF EXISTS public."23_products" CASCADE;
DROP TABLE IF EXISTS public."23_category_views" CASCADE;
DROP TABLE IF EXISTS public."23_categories" CASCADE;
DROP TABLE IF EXISTS public."23_users_cart" CASCADE;
DROP TABLE IF EXISTS public."23_buying_flow_events" CASCADE;
DROP TABLE IF EXISTS public."23_users" CASCADE;
DROP TABLE IF EXISTS public.utm_stats CASCADE;
DROP TABLE IF EXISTS public."23_e2e_resource_registry" CASCADE;
`

const authHelper = `
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claim.sub', true), ''),
    (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION auth.assign_authenticated_role()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.role IS NULL OR NEW.role = '' THEN
    NEW.role := 'authenticated';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS assign_authenticated_role ON auth.users;
CREATE TRIGGER assign_authenticated_role
BEFORE INSERT OR UPDATE OF role ON auth.users
FOR EACH ROW
EXECUTE FUNCTION auth.assign_authenticated_role();

UPDATE auth.users SET role = 'authenticated' WHERE role IS NULL OR role = '';
`

function psql(sql) {
  return new Promise((resolve, reject) => {
    const child = spawn("docker", [
      "compose",
      "--project-name", "23-store-e2e",
      "--env-file", stackFile,
      "-f", composeFile,
      "exec", "-T", "db",
      "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1",
    ], { cwd: repositoryRoot })
    let stderr = ""
    child.stderr.on("data", chunk => {
      stderr += chunk.toString()
    })
    child.on("error", reject)
    child.on("close", code => {
      if (code === 0) resolve()
      else reject(new Error(stderr.slice(-4000) || `psql exited ${code}`))
    })
    child.stdin.end(sql)
  })
}

export async function applyLocalSchema() {
  const registry = await readFile(path.join(repositoryRoot, "scripts/e2e/create-test-users.sql"), "utf8")
  await psql(dropPublicTables)
  await psql(authHelper)
  for (const file of localSchemaFiles) {
    try {
      await psql(await readFile(path.join(schemaDirectory, file), "utf8"))
    } catch (error) {
      throw new Error(`Local schema ${file} failed: ${error.message}`)
    }
  }
  await psql(`${registry}\nNOTIFY pgrst, 'reload schema';`)
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href

if (isDirectRun) {
  applyLocalSchema().catch(error => {
    console.error(error.stderr?.toString() || error.message)
    process.exitCode = 1
  })
}
