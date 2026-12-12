# 🔎 AI-lint review and Cypress evidence for 23 Store

> [!WARNING]
> **Check Supabase egress before starting any hosted checks.** First confirm whether the database
> is self-hosted. On Supabase Cloud Free, the organization shares **5 GB of uncached egress**
> and a separate **5 GB of cached egress** per billing cycle. Check both readings in Supabase
> Usage, including traffic from other projects. Leave room for normal visitors. Repeated catalog
> reads, file downloads, backups and browser runs can use the remaining allowance.
>
> **API access can stop across the organization.** Supabase normally emails a warning and grants
> a grace period. A continued overage can cause HTTP 402 responses in place of data. A repeat
> overage may have no new grace period. Stop hosted checks before either limit or whenever the
> remaining allowance is unknown. See [Supabase egress quotas](https://supabase.com/docs/guides/platform/manage-your-usage/egress)
> and [service restrictions](https://supabase.com/kb/faqs/platform/exceed-egress-quota).
>
> **Choose how to proceed before sending traffic.**
>
> 1. Wait until the billing cycle rolls over on the **4th** for this account, for example
>    04.12.2026, 04.01.2027 and 04.02.2027. Verify that both counters have reset and access
>    has returned. The two scheduled dates follow this reset.
> 2. Consider [self-hosted Supabase](../dev_readme-self-hosted-supabase.md). Verify bandwidth,
>    backups, monitoring and restore procedures on the new host before switching over.
> 3. Consider a separate **full migration from Supabase to Convex**. Inventory Postgres tables,
>    row-level access rules, Auth, Realtime, Storage links, SQL functions and scheduled jobs.
>    Prove equivalent access controls, data transfer, recovery and rollback before switching.
>    Neither migration is authorized by this review.

- ✍️ **Who writes the tests** — GPT-6.2 Sol on Max or GPT-6.3-Astra on xhigh
- ▶️ **Executor** — GPT-6-luna on Max
- 🗓️ **Scheduled runs** — January 5 and July 5 at 03:23 UTC
- 🌿 **Branch** — `development`
- 📌 **Priority** — P1 · [Status tracker](./plan-00-tracker.md) · Updated 2026-12-12

[Review changes](#review-changes) · [AI checks](#ai-checks) · [AI reports](#report-review) ·
[Full Cypress plan](./plan-25-cypress-monthly-tests.md)

<a id="review-changes"></a>

## 🧩 1. Select the checks for each change

Read the diff, then follow each affected feature from its controls through the server and back to
the stored result. Run every relevant check below on each change. Report findings with the
file and line, observed behavior, impact, and a way to reproduce it. Use the
[code conventions](../dev_readme-code-patterns.md) and [ESLint rules](../tests/utils/lint/rules/)
for checks the tooling already performs.

- [ ] **1. Check every entry point**

  Trace clicks, keyboard submission, alternate buttons, hooks and API routes. For AI search, try
  chat submission and the image button while signed out. Both must enforce their access rules before
  an upload or paid call.

- [ ] **2. Keep upload paths stable across restores**

  Trace each folder and upload call. Use `slugifyEmail(email)` for accounts and `deviceId` for guest
  files. Repeat with a restored account whose Auth UUID changed.

- [ ] **3. Check guest file cleanup**

  Compare each guest-writable bucket in `TBuckets` with the [scheduled
  SQL](../tests/utils/versions/sql/0.1.1/crons.sql). For `23_support-guest-images`, check
  `cleanup_guest_support_images`, expiration, linked files and the active storage provider. Deleting
  a message alone leaves its file behind.

- [ ] **4. Compare scheduled jobs**

  Expand the five cron fields over a week and check overlapping minutes. The checked-in schedule
  places `cleanup_anonymous_tickets` and Monday’s `weekly_ai_price_proposals` at 03:00 UTC. Record
  that overlap for review and check the deployed schedule separately.

- [ ] **5. Repeat an upload**

  Upload the same product image twice, remove one and retry. Check that
  `resolveHighestProductImageIndex` advances past retained files. Test two chat uploads in the same
  second and inspect how `uploadImageFn` handles duplicates.

- [ ] **6. Check slug collisions**

  Run the actual slug functions on `30%`, `30`, `Lörtsy` and `сливки`. Expect a distinct percentage
  suffix and usable transliterations. Check the stored paths.

- [ ] **7. Rebuild URLs from restored rows**

  For every `storageUrlColumns` entry in `backupConfig.ts`, exercise `selectStorageFolder` using
  restored fields and the previous URL. Document any column that needs no rewrite. See the [backup
  guide](../dev_readme-backup.md).

- [ ] **8. Identify the uploader**

  Compare the upload and insert paths. A personalized design uses the buyer’s `user_id` for the file
  folder. The product’s `owner_id` identifies the seller. Test with two different accounts.

- [ ] **9. Compare locale keys**

  Compare the key sets in `en.ts`, `fi.ts`, `ru.ts` and `se.ts` in both directions. Report missing
  and duplicate keys by language. Line order is irrelevant.

- [ ] **10. Verify documentation counts**

  Recount changed lists such as `BACKUP_BUCKETS` from source. Check each mention in the guides,
  examples and directory diagrams, then correct stale counts.

## 🧰 2. Run local checks before hosted work

1. Record the revision, changed files and which checks apply. Run `pnpm test:commit-naming`,
   `pnpm test:eslint-rules`, `pnpm test:e2e-infra`, `pnpm test:unit` and `pnpm test:storage-cli`.
   Use `node --test tests/utils/dev/dev.test.mjs` for the startup prompt. Keep environment-file
   reads disabled during verification. Never open `.env.local` or `.env.local.*`.
2. Run `pnpm lint` and `pnpm type-check`. Regenerate the operation inventory with
   `pnpm e2e:inventory`. Compare it with the [request map](../tests/e2e/coverage/request-map.json)
   and [provider checks](../tests/e2e/coverage/provider-capabilities.json). Record missing
   success, validation, authorization, timeout, retry and failure cases for each affected operation.
3. For an authorized isolated run, select a group such as
   `pnpm test:e2e:groups --group=all-ai-req`. Use `pnpm test:e2e:acceptance` for local acceptance.
   Keep the results separate from hosted evidence. Stop any Docker services started for the task
   and check that none remain running.

## 🔐 3. Verify the production revision and test scope

Follow the [scheduled Cypress plan](./plan-25-cypress-monthly-tests.md) and
[runner guide](../tests/e2e/dev_readme-cypress-weekly.md). Vercel serves the website from `development`.
Only push for an authorized release. Verify that the deployment serving `NEXT_PUBLIC_PRODUCTION_URL`
matches the tested commit. Use the [runner configuration](../tests/e2e/config.mjs) and approved
process or CI credentials. Keep secrets and customer data out of reports.

The Cypress workflow runs at 03:23 UTC on January 5 and July 5. Its existing `pnpm e2e:weekly`
command currently stops after inventory and read-only preflight with `INCOMPLETE`. The replay
command has the same hold. Keep the existing schedule and hold. Before any authorized hosted
batch, record both egress readings, estimate the transfer, start with one small check, and
measure again before continuing. Stop if either reading is missing, the allowance is insufficient
or a service restriction appears. Never run extra CI jobs to repeat a failed check.

Keep customer records and provider settings read-only. Before any future write, verify an
isolated test resource, authenticated ownership for the current run, approval for costs and
messages, and a cleanup path. Verify each persisted change independently. Stripe test mode
alone does not establish isolation. If any check is missing, block that case.

<a id="ai-checks"></a>

## 🤖 4. Check browser behavior and provider failures

Use the [scheduled browser cases](../tests/e2e/monthly/) to map product creation and editing,
payments, support chat, personalization, account access, backup and recovery. Confirm visible
behavior, actual requests, stored state and cleanup on the same revision. Never fabricate a
hosted response. Use controlled failures only in isolated tests.

| AI or provider case | Browser and state checks |
| --- | --- |
| Valid response | Verify product IDs, price, quantity, translation and category against the catalog. Check the final cart and file count. |
| Empty input, invalid image or unauthorized access | Show a correction before a paid request. Check that no upload, order or cart write occurred. |
| Quota, rate limit, invalid credentials or disabled model | Distinguish billing, wait-and-retry and manual recovery. Keep input, release the spinner and hide provider details. Simulate these locally without spending credits to force a fault. |
| Malformed response, moderation refusal or timeout | Reject invalid data, keep the prompt and any completed upload, and offer an appropriate retry. Verify that no partial product appears. |
| Lost response or downstream failure | Check R2 or Supabase Storage, Stripe and database state before retrying. Reuse completed work and verify one final object, price and cart change where applicable. |

### 💬 Verify assistant answers and tool calls

Use [isolated AI checks](../tests/e2e/real/all-ai-req.cy.ts) for controlled failures and
[chat memory checks](../tests/e2e/monthly/ai-chat-memory.cy.ts) for authorized hosted verification.

- **Catalog answers** — Start with a known product, a sold-out variant and a missing product.
  Compare IDs, stock, price and quantities with the catalog. A made-up ID or invalid quantity
  must leave the cart unchanged. Judge factual results without requiring identical wording.
- **Tool calls** — Send twice, interrupt the response and reopen the conversation. Trace each
  accepted tool call to one intended cart or image effect. Check the visible quantity after
  refresh. An ordinary text reply must cause no write to the cart.
- **Memory** — Use two separate test accounts. Check account A’s history after reload, then
  verify account B sees none of it. Clear A’s history and verify Redis and Pinecone independently
  through `/api/e2e/ai-memory`. B’s history must survive.
- **Recovery** — For each failure verify the message, retained draft, released controls and
  actual attempt count. For calls using `openaiRequest.ts`, check the default 30 s and 90 s
  attempts. Translation uses 45 s then 90 s. Check bounded retries for a transient 429 and
  no automatic retry for exhausted credits. Simulate these conditions locally.

### 🖼️ Verify generated images and quotas

Use [AI tools](../tests/e2e/monthly/ai-tools.cy.ts) and check the counters through
`/api/e2e/ai-image-quota` for the authenticated run account.

1. Check invalid input and sign-in requirements before a paid request. For success, decode
   the image, verify its bytes and confirm the preview belongs to the current request.
2. Check the fifth daily attempt and blocked sixth attempt. Verify the UTC-day reset in
   isolation. Distinguish an attempt reserved before a provider failure from a denial at the cap.
3. On a separate account, prepare the purchase counter at 49 through the test-only route.
   Verify the 50th success and 51st denial. A denial must produce zero additional provider calls.
4. Confirm a verified sandbox purchase resets the purchase counter exactly once. Replay the
   confirmation in isolation. A canceled or unpaid checkout must reset neither counter.
   The daily allowance must survive a successful purchase unchanged.

### 💶 Audit weekly AI pricing reports

The price research job has its own weekly schedule. Test the following cases on isolated
data. **Do not trigger the production pricing webhook for a test.** It selects eligible
products across owners. Review the [pricing workspace](./plan-17-ai-price-proposals-admin-workspace.md)
and compare the Pricing tab with `23_ai_price_runs` and `23_ai_price_proposals`.

| Case | Expected evidence |
| --- | --- |
| No eligible products | A skipped run, zero proposals and zero model requests. Check both owner and product switches. |
| Duplicate weekly trigger | The same week key resolves to the existing run. No additional research or duplicate proposal appears. |
| Completed research | Reconcile eligible products, proposal count, owner, source links, reason and variant prices. Verify the 300-character reason limit and the ±12.5% baseline bound. |
| Pending or rejected | The storefront and Stripe TEST price remain unchanged. Another owner cannot review or approve the proposal. |
| Approval or manual edit | Compare Supabase, Stripe TEST and the refreshed storefront. Approval preserves the baseline. A manual price edit updates it and expires stale proposals. |
| Partial failure | Exercise missing product results, malformed output, a failed write and a lost approval response. Check run status, old proposals and orphaned prices before any retry. |

Record the weekly run ID separately from the E2E run ID. Include counts of eligible, proposed,
approved, rejected and expired items. Flag any unexpected live price change immediately.

<a id="report-review"></a>

## 📋 5. Review the AI test report

Use the [report requirements and offline tests](./plan-25-cypress-monthly-tests.md#ai-reports).
The test writer defines the expected outcome and independent checks before the run.
The executor records observed results and verifies the generated summary against the evidence.

- [ ] Match each finding to its run ID, source revision, scenario and sanitized evidence.
- [ ] Reconcile the customer-visible result with the stored result. Call out disagreement.
- [ ] For each AI feature, record model, provider request IDs when available, attempts, elapsed
      time, quota changes and completed writes. Report unknown usage or cost as unknown.
- [ ] Label suspected causes as hypotheses. Keep untested branches and missing access visible.
- [ ] Verify a fix with the original failing case and a nearby success case on the same revision.
      For a write, include duplicate prevention and cleanup evidence.

### 🛒 Check the rest of the customer journey

Use the [browser checklist](./plan-25-cypress-monthly-tests.md#browser-journeys) for language
changes, keyboard access, short screens, stock conflicts, payment callbacks and interrupted
uploads. Check these flows again when an AI action changes a cart, product or stored image.

## 📎 6. Record evidence and remaining work

For each check, record the revision, deployment, run ID, timestamp, test identity, initial and
final usage readings, result and sanitized evidence path. Keep reports, screenshots, videos,
provider journals and cleanup results under `tests/e2e/artifacts/`. Use `pnpm e2e:report` for the
scheduled summary. GitHub Actions retains the uploaded evidence for 14 days.

A mapped case still needs a matching runtime trace, independent readback for writes, and
confirmed cleanup. Record failures with reproduction steps. Mark missing services, absent
permissions, unverified deployments and skipped cases as blocked or incomplete. Keep them
open in the tracker until the same revision passes. No hosted execution is claimed here.
