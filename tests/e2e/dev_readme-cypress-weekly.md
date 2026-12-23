# Twice-yearly Cypress production checks

**Safety hold:** The scheduled runner currently performs only inventory and read-only preflight,
then reports `INCOMPLETE` even if those checks pass. It does not start browser journeys, create
provider resources, send messages, or run cleanup. The typed dispatch has the same hold. Resuming
requires implementing and verifying a genuinely isolated application and provider target, keeping
production health read-only, and obtaining explicit approval for any provider costs or messages.
Stripe TEST mode alone does not establish isolation or approval. No flag currently bypasses this hold.

The Plan 25 suite uses a real browser against `NEXT_PUBLIC_PRODUCTION_URL`, real production website
requests, real Supabase records, the deployed application's provider credentials, and Stripe TEST.
It does not mock API responses. GitHub Actions runs it at 03:23 UTC on January 5 and July 5 in
`.github/workflows/cypress-monthly.yml`. The schedule has two dates each year. The filename, the
`tests/e2e/monthly/` path, `run-monthly-once` and `pnpm e2e:weekly` remain compatible with
existing commands. The [workflow](../../.github/workflows/cypress-monthly.yml) sets the dates.
Review [Supabase usage](../../plans/plan-26-ai-lint.md) after the reset on the 4th.
See [AI reports and evidence checks](../../plans/plan-25-cypress-monthly-tests.md#ai-reports).

## What the scheduled job needs

The job reads these values from the process environment when they are already present:

- `NEXT_PUBLIC_PRODUCTION_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY`
- `STRIPE_SECRET_KEY`, which must be a Stripe TEST key matching the deployed website's TEST account

The deployed production website performs OpenAI, Resend, AWS/Lambda, storage, Redis, Pinecone, Telegram,
and Pusher work using its existing runtime configuration. Do not copy those credentials into the job
or create a second provider account for E2E. `NEXT_PUBLIC_PUSHER_APP_KEY` is already configured;
the browser subscribes through the real deployed client and the server publishes through its runtime
configuration.

There is no OpenAI spending cap prerequisite. The suite runs its finite declared provider actions
once, Cypress retries are disabled, and retries are limited by application code. The local provider
action journal records operation, attempts, ids, and outcome; it does not estimate or cap dollars.

The job has no push, PR, or deployment trigger. One typed run-monthly-once starts the same held
inventory and preflight as the schedule. It compares the checkout SHA to the production deployment
and keeps sanitized evidence for 14 days. A second attempt of the same scheduled job skips the run.
The held runner does not start local services automatically. When needed for separate local work,
`pnpm e2e:data-services` starts the self-hosted Postgres, GoTrue, PostgREST, gateway, Redis, and
Redis HTTP services in `tests/utils/e2e/docker/docker-compose.yml`.

## Supabase setup and run-owned data

Apply [tests/utils/e2e/create-test-users.sql](../utils/e2e/create-test-users.sql) once to create the
service-role-only `23_e2e_resource_registry`. It does not create permanent test accounts. The
runner creates four temporary Auth users for each run, tags each with admin-controlled
`app_metadata.e2e_suite = "23-store"` and the exact run id, and derives their password from the
existing Supabase service key plus that exact run id. This lets a later run recover an old test
account if the earlier runner stopped before cleanup. For accounts created with an older
one-time password, recovery first checks the immutable run marker, resets only that account's
password, and signs in to clean its dependent provider data. Cleanup deletes the users after
dependent resources are cleaned.

The resource registry records exact product, support, storage, AI-memory, worker, category, and
Stripe TEST ids. Cleanup uses exact owner/run markers and verifies absence. It refuses live or paid
Stripe sessions, keeps an Auth user while dependent cleanup remains, and fails the job when a
resource remains unresolved.

## Real provider verification and cleanup

- `GET /api/e2e/stripe-mode` is a read-only mode check. The runner and deployed website must both pass
  Stripe TEST checks before any write.
- Product translation completion is proved by actual translated Supabase values and the actual
  Pusher event. The job does not need CloudWatch access.
- Email status is checked by `/api/e2e/resend-status`, which authenticates the run account and uses
  the deployed Resend key to verify exact provider id, recipient, subject, and delivery event.
- AI memory readback and cleanup use `/api/e2e/ai-memory`, which authenticates an account using its
  immutable run marker and uses the deployed Redis and Pinecone keys to inspect/clear only that
  account's key and namespace.
- Storage uploads return their public URL. Cypress verifies exact bytes and SHA-256 through the real
  URL, deletes through the owner-authorized `/api/storage/delete` route, and verifies public absence.
  Cleanup does not need R2 credentials in the job.
- Stripe TEST product, price, and Checkout readback/cleanup continue through the runner's existing
  Stripe TEST key and exact run-owned ids.

All test routes make actual provider calls or read actual persisted provider state. They do not
return canned results. The `/api/e2e/*` website routes require a bearer session for a test account whose
admin-controlled suite and run markers match the request.

The provider matrix in `tests/e2e/coverage/provider-capabilities.json` also covers Supabase, Turnstile,
Google OAuth, Stripe TEST, PayPal sandbox, wallet test networks, Yandex, OpenAI, Redis, Pinecone,
Lambda, Pusher, Resend, Telegram, S3-compatible storage, Google price research, and CoinMarketCap.
Each provider uses the deployed website's existing configuration. Any real operation without a verified
success path and independent outcome remains incomplete.

## Run locally

```sh
pnpm e2e:inventory
pnpm e2e:preflight
pnpm e2e:weekly
```

Commands use [the runner configuration](./config.mjs) and values supplied by the invoking process. They never read
`.env.local`. The safety hold also stops local replay because this runner cannot prove that the
local application uses isolated providers. A replay command, once isolation and approval exist, is:

```sh
E2E_BASE_URL=http://localhost:3023 pnpm e2e:replay --spec tests/e2e/monthly/product-edit.cy.ts --seed 250
```

The local production build must be started separately and still contacts real Supabase and provider
services. Do not use local mocks as evidence for the scheduled report.

## Coverage status

The source inventory in `tests/e2e/artifacts/request-inventory.json` records actual route/provider
operations and awaited expressions. The latest audit found 661 request/provider operations and
1,082 required network/provider async expressions, with zero unmapped rows; the inventory regenerates every run and counts
may change with source. Reviewed mappings live in `tests/e2e/coverage/request-map.json`. The browser cases are under `tests/e2e/monthly/`, but they are not full coverage by themselves. A source mapping
is not runtime proof; every required operation needs a real result and independent verification.
`pnpm test:e2e-infra` checks the infrastructure and rejects response stubs in scheduled specs.

No real provider or business flow is permanently excluded. Backup, restore, maintenance, and
alternative payments must use real sandbox services and exact run-owned targets. Never change
shared customer data or use live payment credentials. If a safe real success path is unavailable,
keep it `INCOMPLETE` until the website has a run-scoped path or a real disposable destination.

## Deployment status

The production test routes and application fixes must be deployed before the scheduled job can
exercise them. Compare `summary.json` deployment SHA with the checkout SHA. No successful production
run should be claimed until the job contains real provider readbacks and a complete cleanup report.

## Local repository acceptance

`pnpm test:e2e:acceptance` captures the revision, Git dirty state and file hashes in a sanitized
snapshot inside the checkout. It runs a production build, all registered local browser
groups and the development quality checks against that copy. Its Docker project and credentials
belong to one attempt. The runner removes its containers and volumes when finished.

Reports, inventory candidates, browser results, video, JUnit, screenshots on failure, and the
controlled provider journal go to `tests/e2e/artifacts/attempts/<attempt>/`. The current local stack
provides Postgres, GoTrue, PostgREST, Supabase Storage and Redis. Local Stripe and OpenAI responses come from the
controlled HTTP provider. The full command exits nonzero while operation reviews, execution
evidence or authorized external sandbox verification are missing.

`pnpm test:e2e:groups --group=auth,products-crud` runs only the named groups. Its report has
`local-browser-groups` scope. The scheduled production safety hold stays in effect.

The existing twice-yearly schedule also runs the isolated acceptance command and uploads its report in
the same job. The typed manual dispatch continues to run the read-only checks.
