BEGIN;

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
CREATE EXTENSION IF NOT EXISTS supabase_vault CASCADE;

CREATE OR REPLACE FUNCTION public.execute_any_sql(query text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $migration$
BEGIN
  EXECUTE query;
END;
$migration$;

ALTER FUNCTION public.execute_any_sql(text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.execute_any_sql(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.execute_any_sql(text) TO service_role;

CREATE OR REPLACE FUNCTION public.get_all_table_names()
RETURNS TABLE(table_name text)
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $tables$
  SELECT tables.tablename::text
  FROM pg_catalog.pg_tables AS tables
  WHERE tables.schemaname = 'public'
  ORDER BY tables.tablename;
$tables$;

REVOKE ALL ON FUNCTION public.get_all_table_names() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_all_table_names() TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
