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
4. Create or update the version’s SVG in `docs/versions/` and embed it beside its release notes here.
   Use the version number and change in the filename, such as `0.1.2-email.svg`.

## Illustrate a version update

Start with the version entry in [versionHelpers.ts](./versionHelpers.ts). Open its update function
and follow the calls into [VersionSDK.ts](../sdk/Version/VersionSDK.ts), including the SQL files,
action arguments, email content, or TSX component that defines the result. The SDK lists what a
version *can* do. The release code tells you which objects, recipients, and controls to draw.
Give each distinct change in the version its own panel. When one change triggers another,
connect the panels with an arrow labelled with the triggering action.

Use **DB Schema · table_name** as the visible subtitle for each affected table. Copy the name
from the migration, for example **DB Schema · 23_users**. For a UI change, put the exact
component filename, including `.tsx`, in the visible panel description and the SVG’s `<desc>`.
A change to the support button names `SupportButton.tsx`. A mixed update shows both labels.

| Change in the release | What the SVG should show |
| --- | --- |
| Add or remove a column | For `addColumnToTables` or `ADD COLUMN`, shade the full new column **green** in the after table and label it **+ New column**. Show a sample value or the declared default. For `deleteColumnsFromTables` or `DROP COLUMN`, shade the old column **red** in the before table, label it **− Removed column**, and omit it from the after table. |
| Rename or migrate columns | For `updateTables({ renameColumn })`, label the change **Renamed · old → new**. Keep the same row ID and value on both sides. For `migrateColumns`, follow the configured source fields and mapping, and show how one sample value transforms. |
| Create or drop a table | For `CREATE TABLE`, frame the whole table in **green** and label it **+ New table**. Include its name, key, and relevant fields. For `deleteTables` or `DROP TABLE`, show the old table in **red** and label it **− Removed table**. |
| Insert a row or change data | For `appendDBRows`, show an existing row for context and highlight the inserted **row** in green. For an update, keep the row key visible and mark the affected **cell** with its old and new values. |
| Send an email | Draw the message with its actual sender, subject, and representative body. Identify the audience and the event that queues or sends it. Follow `sendEmailToUser` or the release’s delivery action to determine who gets it. |
| Add or change UI | Draw the affected TSX component at the same size and in the same state before and after the release. Match its visible labels, layout, and icons. Point to the changed control and show the result of using it when interaction matters. |
| Change another behavior | Draw the smallest example that exposes the effect. For `updRedis`, show the key and the changed property or list item. For a policy, show the role, operation, and access outcome. For a cron change, show the schedule and the work it triggers. |

### 0.1.1 · Add a column and a table

These are two changes from the [0.1.1 schema](../../tests/utils/versions/sql/0.1.1/tables.sql).
Both use `IF NOT EXISTS`. Green marks what the release creates when that object is missing.

![Version 0.1.1 adds password_reset_required with a default of false to 23_users and creates the 23_versions table when missing.](../../docs/versions/0.1.1-schema.svg)

### 0.1.2 · Send a release email

After the matching deployment succeeds, the [0.1.2 update](./v0/v.0.1/v.0.1.2/update_v.0.1.2.ts)
queues the announcement once per distinct confirmed store address. The preview uses a placeholder for the configured store URL.

![Version 0.1.2 queues an email from updates@jokik.fi to confirmed store addresses with the subject “Jokik has been updated to version 0.1.2”.](../../docs/versions/0.1.2-email.svg)

### Worked example · Remove a column, rename a field, or add a control

The schema and UI panels below are illustrative. In the fictional inventory table, follow SKU
`P-08` through the rename. Its value `Lamp` survives while `old_tag` disappears. The separate UI
example uses the layout of `RequestReplanishmentButton.tsx` and the same sample count of three in
both states, so the new badge is the only change a reader sees.

![Before and after examples show the inventory table losing old_tag and retaining its values as title becomes name. RequestReplanishmentButton.tsx gains a count badge.](../../docs/versions/rename-removal-ui-example.svg)

Before committing, match each label, default, and state transition to the release diff. Keep
unaffected fields neutral, pair color with a text label, and use fictional records. Render the
SVG at its embedded width and at a narrow width to check the longest identifier and the smallest
label. See the [SVG drawing guide](../../dev_readme-ui-svg.md) for framing and component mockups.
