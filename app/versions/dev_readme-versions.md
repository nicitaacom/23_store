# Apply Jokik versions

| Version | Release task |
| --- | --- |
| `0.1.1` | Create missing store schema, storage policies, functions, triggers, enums and cron jobs. |
| `0.1.2` | Email confirmed Jokik profiles once per address to announce version 0.1.2. |

## Release reviewed contributor changes

❌ **Admin visit** — An admin visits Jokik, the website matches their user ID, and that visit
starts the production update.

✅ **GitHub Actions** — After the one-time setup, merging your reviewed PR into `development` is
all you need to do. GitHub Actions applies pending versions to production.

1. 📝 The contributor includes the schema changes in a version. You review the SQL in the PR.
2. ⚙️ The merge starts the release workflow. It uses the production Supabase credentials and
   reads `23_versions` to skip completed versions. [Release workflow](../../.github/workflows/versions.yml)
3. 🔒 PostgreSQL applies each pending schema version in a locked transaction and records completion
   in the same commit. Website requests run independently of this workflow.
4. 📧 After Vercel deploys the matching commit, the workflow sends pending release emails. A retry
   resumes from the delivery records.

The [one-time Supabase setup](../../dev_readme-supbase-sql.md#2-one-time-setup-for-execute_any_sql-and-cron-jobs)
lets later releases run without opening the SQL Editor.

## Check and apply versions

- `pnpm versions:dev --check` reports version status using `.env.development.local`.
- `pnpm versions:dev` applies database versions using that same file.
- `pnpm versions:apply` uses the Supabase settings supplied by the deployment.
- `pnpm versions:apply --announce` also sends pending release emails. The production workflow
  uses it after Vercel reports a successful production deployment for the same commit.

Use `VersionSDK` in server-side versions for schema changes, Supabase row inserts and Redis updates.
`sendEmailToUser` sends to one address via Resend. `sendEmailToAllUsersAction` processes a release's
queued recipients. Both accept `legal`, `updates` or `payment` as the sender name at `jokik.fi`.

## Retry a release

Rerun the failed release workflow or apply versions again once the error is resolved. Release
0.1.2 takes one snapshot of confirmed store addresses and normalizes and deduplicates them. It
records each successful Resend submission so the next run can continue with pending addresses.

Resend keeps an idempotency key for 24 hours. The runner retries pending submissions for up to
23 hours from the first attempt. For an older unresolved attempt, check the Resend delivery
history before updating its state in `23_version_email_deliveries`. This avoids a second send if
Resend accepted the first request and the response was lost.
[Resend idempotency keys](https://resend.com/changelog/idempotency-keys)

## Add a version

1. Add a release entry and its new version files. Keep applied SQL files in their original version.
2. Add the version in execution order in `versionHelpers.ts` and bump `package.json`.
3. Review the SQL in the pull request, including object guards, data changes, RLS, and grants. The
   GitHub workflow applies the reviewed database versions on `development`.
