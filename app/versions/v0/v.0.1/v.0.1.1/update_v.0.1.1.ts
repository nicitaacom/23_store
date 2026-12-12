import { readFile } from "node:fs/promises"

import { versionSDK } from "@/sdk/Version/VersionSDK"

export const schemaVersion = "0.1.1"

const sqlDirectory = new URL("../../../../../tests/utils/versions/sql/0.1.1/", import.meta.url)
const schemaFiles = ["tables.sql", "functions.sql", "storage.sql", "crons.sql"]

export async function updateV_0_1_1(): Promise<void | string> {
  const statements = await Promise.all(schemaFiles.map(file => readFile(new URL(file, sqlDirectory), "utf8")))
  return versionSDK.executeSQL(`
    DO $apply_version$
    BEGIN
      PERFORM pg_advisory_xact_lock(23, 1);
      IF has_function_privilege('anon', 'public.execute_any_sql(text)', 'EXECUTE')
        OR has_function_privilege('authenticated', 'public.execute_any_sql(text)', 'EXECUTE') THEN
        RAISE EXCEPTION 'Apply the one-time versioning SQL to restrict execute_any_sql to the service role';
      END IF;
      IF to_regclass('public."23_versions"') IS NOT NULL THEN
        IF EXISTS (
          SELECT 1 FROM public."23_versions" WHERE version = '${schemaVersion}' AND applied_at IS NOT NULL
        ) THEN
          RETURN;
        END IF;
      END IF;

      EXECUTE $version_sql$
      ${statements.join("\n")}
      $version_sql$;

      INSERT INTO public."23_versions" (version, applied_at) VALUES ('${schemaVersion}', now())
      ON CONFLICT (version) DO UPDATE SET applied_at = EXCLUDED.applied_at;
      PERFORM pg_notify('pgrst', 'reload schema');
    END
    $apply_version$;
  `)
}
