## 1. Shared UTM

The `utm_stats` table is shared by the store, portfolio, Jotion, and Jompanion. Set it up once in the
shared database using [shared-utm.sql](tests/utils/versions/sql/shared-utm.sql). The store's release
runner leaves this table out of its versioned changes.

The four nullable geo columns let the store read from columns while the other projects continue
writing their JSON in `user_agent`. On PostgreSQL 16 or later, the following optional backfill
fills only missing values and skips malformed JSON.

```sql
WITH agents AS (
  SELECT id, CASE WHEN pg_input_is_valid(user_agent, 'jsonb') THEN user_agent::jsonb END AS fields
  FROM public.utm_stats
  WHERE country_code IS NULL OR country IS NULL OR region IS NULL OR city IS NULL
)
UPDATE public.utm_stats AS visit
SET country_code = COALESCE(visit.country_code, NULLIF(agents.fields ->> 'countryCode', '')),
    country = COALESCE(visit.country, NULLIF(agents.fields ->> 'country', '')),
    region = COALESCE(visit.region, NULLIF(agents.fields ->> 'region', '')),
    city = COALESCE(visit.city, NULLIF(agents.fields ->> 'city', ''))
FROM agents
WHERE visit.id = agents.id AND agents.fields ? 'countryCode';
```

## 2. One-time setup for execute_any_sql and cron jobs

Run [bootstrap.sql](tests/utils/versions/sql/bootstrap.sql) as `postgres` in the Supabase SQL Editor
once per database. It enables `pg_cron`, `pg_net` and Supabase Vault, and grants
`public.execute_any_sql(text)` and `public.get_all_table_names()` to `service_role`. Running it on
an existing installation also removes the prior public, anonymous and authenticated grants to
those functions.

Keep the service-role key in server-side settings. The version runner submits only SQL from the
reviewed repository. In GitHub Actions, use the production `NEXT_PUBLIC_SUPABASE_URL` and
`SUPABASE_SECRET_KEY`. Release announcements use `RESEND_SECRET` and `NEXT_PUBLIC_PRODUCTION_URL`
and send from `updates@jokik.fi`.

Set these values in Supabase Vault to enable the jobs that call website endpoints. Keep any
existing values for the same database and deployment.

| Vault name | Value |
| --- | --- |
| `keys_webhook_base_url` | Website origin, with no trailing slash |
| `keys_webhook_secret` | The website deployment's `CRON_SECRET` |
| `price_webhook_base_url` | Website origin, with no trailing slash |
| `price_webhook_secret` | The website deployment's `PRICE_WEBHOOK_SECRET` |

`pnpm versions:dev --check` reads version state with `.env.development.local`.
`pnpm versions:dev` applies pending database versions to that database. Merges into
`development` run the production database versions through
[the release workflow](.github/workflows/versions.yml).

## 3. Tables, RLS, and indexes

Version **0.1.1** applies [tables.sql](tests/utils/versions/sql/0.1.1/tables.sql). It creates the store
tables, adds missing columns, enables RLS, and creates missing policies and indexes. It keeps
existing ownership policies and removes the older product insert policy that checked only the
user's role. The AI pricing toggle is the only profile column that authenticated users may
update directly.

[storage.sql](tests/utils/versions/sql/0.1.1/storage.sql) creates missing storage buckets and access
policies, including the private staging bucket. It keeps the settings on existing buckets. The
retired `23_public-images` and `23_public` buckets remain available for backup relinking if they
exist. See the [storage runbook](dev_readme-storage.md) and
[migration and rollback instructions](dev_readme-storage-migration.md).

![Support chat images](public/docs/support/support-image-upload-workflow.png)
![Avatar URL workflow](public/docs/auth/avatar-url-workflow.png)

Store tables restore in foreign-key order. See the [backup runbook](dev_readme-backup.md).
The `23_versions` and `23_version_email_deliveries` tables record release progress for the
current database. They stay out of portable store backups.

## 4. Cron jobs, functions, triggers, and enums

Version **0.1.1** applies [functions.sql](tests/utils/versions/sql/0.1.1/functions.sql),
[storage RPCs](tests/utils/versions/sql/0.1.1/storage.sql), and
[crons.sql](tests/utils/versions/sql/0.1.1/crons.sql). It creates the email delivery enum before
its table, then creates the trigger that records when Resend accepts an email. Existing
functions, triggers and cron jobs keep their definitions. Each database version records
completion in the same transaction as its SQL.

| Job | Schedule (UTC on the default Supabase configuration) |
| --- | --- |
| `cleanup_anonymous_tickets` | Daily at 03:00 |
| `weekly_ai_price_proposals` | Mondays at 03:00 |
| `keys_check` | Daily at 04:00 |
| `cleanup_guest_support_images` | Sundays at 03:05 |
| `23_storage_staging_cleanup` | Daily at 03:15 |
| `23_storage_cleanup_resume` | At minutes 7, 17, 27, 37, 47, and 57 |

Missing Vault values leave the HTTP jobs idle. Storage cleanup also requires
`storageConfig.cleanupEnabled=true` in the website deployment. Existing jobs keep their active flags
and commands, including any historical guest cleanup job. The [storage cleanup runbook](dev_readme-storage.md)
documents the deliberate switch to provider cleanup for those older installations.

For cron checks, inspect `cron.job` and `cron.job_run_details` in Supabase. The
[environment check runbook](dev_readme-ci.md) documents the website's production checks.
See [Supabase Auth setup](dev_readme-auth.md) for authentication templates and provider URLs.
