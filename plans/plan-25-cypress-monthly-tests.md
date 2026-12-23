# 🧪 Cypress E2E tests and AI reports for 23 Store

> [!WARNING]
> **Check both [Supabase egress allowances](./plan-26-ai-lint.md) before hosted testing.**
> Supabase Cloud Free allows **5 GB uncached** and **5 GB cached** per organization per cycle.
> Continued overuse can restrict API access with HTTP 402. Verify both counters after the
> reset on the 4th and leave room for visitors. Stop if either reading is missing or too high.
> The calendar alone cannot confirm remaining capacity.

- ✍️ **Who writes the tests** — GPT-6.2 Sol on Max or GPT-6.3-Astra on xhigh
- ▶️ **Executor** — GPT-6-luna on Max
- 🗓️ **Scheduled runs** — January 5 and July 5 at 03:23 UTC
- 🌿 **Branch** — `development`
- 📌 **Priority** — P1 · [Status tracker](./plan-00-tracker.md) · Updated 2026-12-12

> [!IMPORTANT]
> **Hosted browser journeys are on hold.** The scheduled workflow runs read-only production
> preflight and a separate isolated acceptance suite. The manual dispatch runs preflight only.
> A healthy preflight still leaves the hosted result `INCOMPLETE`.
> The workflow does not automatically verify the Supabase egress counters. Add and test that
> check before enabling hosted journeys. Missing readings must keep those journeys blocked.

[Run order](#run-order) · [Browser journeys](#browser-journeys) · [AI reports](#ai-reports) ·
[Acceptance checks](#acceptance-checks) · [Current coverage](#current-coverage)

<a id="run-order"></a>

## 🧭 Run the checks in order

1. **Before a run**, record the source revision, target, UTC time and both egress readings.
   Check the [workflow](../.github/workflows/cypress-monthly.yml) for an existing run.
2. **Check the source locally** using the [AI-lint checklist](./plan-26-ai-lint.md).
   Review changed requests and their coverage before using provider resources.
3. **Check the production target** through the scheduled inventory and preflight. Compare the
   runner SHA with the deployed SHA. Record the first blocker and every skipped step.
4. **Read isolated acceptance separately** in `attempts/<attempt>/acceptance.json`.
   Inspect browser failures even when production preflight stopped early.
5. **Review the reports** and verify cleanup. Keep unresolved failures and missing evidence open
   in the tracker. Use the same revision for the browser trace and the stored result.

The workflow keeps its existing filename, `pnpm e2e:weekly` command, `tests/e2e/monthly/` directory
and manual `run-monthly-once` input. Only the workflow cron sets the two automatic dates.
Regular CI, store health and the weekly pricing job have independent schedules.

### What counts as evidence

Once the hosted hold is lifted, use Cypress against the verified deployment. Click the real controls, send the real
application requests, and verify the results in Supabase and the real provider services. Do not
mock or replace API responses. A pass requires the user-visible result, successful actual requests,
and independent readback where the operation writes data.

The scope is every network request, provider operation, realtime subscription, and background job
found by `tests/utils/e2e/inventory-requests.mjs`, including every awaited call and returned promise that
reaches those operations. The inventory is regenerated from the current source on every run; do not
freeze the current operation count or declare a route covered from its source mapping alone. See the
[current inventory](#current-coverage) for outstanding mappings. The report must
show runtime evidence for each required operation id. An operation that is missing, skipped, blocked, mapped without execution, or
lacking independent verification keeps the run `INCOMPLETE`.

Check the regressions visible in the supplied screenshots. Look for translation errors that leave a
misleading toast, unsaved-change dialog controls disabled while another request is pending, and
buttons that become unusable during background work. It must also exercise quick repeated input at
about 250 ms between actions without waiting for animations or disabled states to finish.

## 🛡️ Protect customer data and provider accounts

1. Target `NEXT_PUBLIC_PRODUCTION_URL`. Do not silently fall back to localhost. A local replay is
   allowed only when explicitly passed `E2E_BASE_URL`; it must still use the configured real Supabase,
   Stripe TEST, and real provider services.
2. Never mock an API response, AI result, provider result, database result, payment, or Pusher event.
   `cy.intercept` may observe a request and call `request.continue()`. It may delay the real response
   for a race test, but may not alter its status or body. `tests/e2e/no-mocked-responses.test.mjs`
   guards every scheduled spec.
3. Keep provider keys in the deployed application's existing runtime configuration. Do not create a
   second E2E provider account or copy OpenAI, Resend, AWS, R2, Redis, Pinecone, Telegram, or Pusher
   server credentials into the scheduled job. The already configured `NEXT_PUBLIC_PUSHER_APP_KEY` is
   sufficient for browser subscriptions; server publishing uses the deployed application's config.
4. The scheduled job needs only the existing production URL, Supabase URL/anon/service-role access,
   and a Stripe TEST secret key. The Stripe TEST key must match the deployed application's TEST
   Stripe account. The suite must stop before any payment or Stripe mutation if production reports
   live mode or if TEST-account readback fails.
5. Do not require an OpenAI dollar cap or ask the user to create one. The user controls OpenAI
   billing. The suite's call plan is finite: run each declared scenario once, keep inputs small, do
   not enable Cypress retries, and let application code perform only its bounded retries. Record
   actual provider request ids and attempts when the application exposes them. A missing spending
   limit is never a setup blocker. The run-owned image account must stay within the product's actual
   five-image daily cap; do not repeatedly generate images just to probe a blocked path.
6. Never read, source, copy, or otherwise access `.env.local`. Use variables already supplied by the
   runner or documented names from `.env.example`. Do not print or upload credentials.
7. Every disposable row, test account, uploaded object, Stripe TEST resource, support ticket, and AI
   memory resource must be registered under the current run id. Delete exact run-owned resources and
   verify absence before marking cleanup complete. Never delete by a broad prefix or reset shared
   customer data.
8. Do not call a journey covered merely because its spec exists. The report must show which real
   operations executed and which still lack runtime evidence. Production code must be deployed before
   claiming a production run tested that code.
9. No provider, route, business flow, or error path is permanently exempted from acceptance. If a
   production-wide mutation cannot safely use run-owned data, add a real run-scoped application path
   or use a separate disposable destination with the same real provider integration. Keep the
   affected operation `INCOMPLETE` until its actual success path and cleanup have been verified.
10. Measure elapsed time for each observed browser request and provider operation. Publish per-route
    and per-provider p50/p95 and enforce reviewed, operation-specific budgets once successful real
    runs establish the baseline. Keep interaction responsiveness separate: the next user action must
    remain usable at the requested 250 ms cadence while network work is pending.

## 🗂️ Locate the runners and provider checks

- Cypress setup and tasks: `tests/e2e/cypress.config.ts`
- Production URL, service checks, deployment SHA, and Stripe TEST gate:
  `tests/utils/e2e/preflight.mjs`
- Scheduled runner, per-run password derivation, artifacts, and cleanup invocation:
  `tests/utils/e2e/run-weekly.mjs`
- Password derivation for run-owned accounts:
  `tests/utils/e2e/run-password.mjs`
- Temporary Supabase Auth users, product fixtures, database readback, and resource registry:
  `tests/utils/e2e/fixtures.mjs`
- One-time Supabase cleanup-journal SQL: `tests/utils/e2e/create-test-users.sql`
- Exact cleanup and recovery: `tests/utils/e2e/cleanup.mjs`
- AST request/await inventory: `tests/utils/e2e/inventory-requests.mjs`
- Reviewed scenarios and request mappings: `tests/e2e/coverage/request-map.json`
- Provider action inventory: `tests/e2e/coverage/provider-capabilities.json`
- Coverage report and repair handoff: `tests/utils/e2e/build-report.mjs`
- Schedule: `.github/workflows/cypress-monthly.yml`
- Isolated acceptance services for Supabase and Redis: `tests/utils/e2e/docker/docker-compose.yml`
- Product translation retry and validation: `app/api/products/translate-field/route.ts`
- Product background worker invocation: `app/api/products/translate-insert/invokeTranslateProductLambda.ts`
- Real storage authorization, upload, and cleanup: `app/libs/storage/authorization.ts`,
  `app/libs/storage/uploads.ts`, and `app/api/storage/*/route.ts`
- Run-account-only Redis/Pinecone readback and cleanup:
  `app/api/e2e/ai-memory/route.ts`, `app/libs/e2e/runAccount.ts`, and
  `app/libs/ai/chatMemory.ts`
- AI image allowance and verified purchase reset:
  `app/api/ai/generate-image/route.ts`, `app/libs/ai/imageGenerationQuota.ts`,
  `app/api/e2e/ai-image-quota/route.ts`, `app/api/verify-payment/route.ts`, and
  `app/api/wallet-payment/verify/route.ts`
- Run-account-only Resend delivery readback: `app/api/e2e/resend-status/route.ts`
- Support persistence and realtime: `app/api/tickets/open/route.ts`,
  `app/api/message/send/route.ts`, and `app/libs/pusher.ts`
- Supplied upload fixture: `tests/e2e/files/Sour Cream 30% Savya LITOVSKAYA.png`

## 🔐 Verify the deployment and test accounts

The scheduled and replay runners stop after read-only preflight with `INCOMPLETE`.
Keep production health checks read-only. Before lifting the hold, verify that the website and
provider targets isolate test data and obtain approval for costs and messages.
Stripe TEST mode alone cannot prove isolation.

1. Confirm the checkout is on `development`. Do not switch branches. Read this plan, `plans/`,
   `dev_readme-eslint.md`, and `commit-patterns.md` before implementation.
2. Read only environment variable names and non-secret service identity. Do not inspect
   `.env.local`, even through build or test commands.
3. Verify that the approved target has the service-role-only `23_e2e_resource_registry`
   defined in `tests/utils/e2e/create-test-users.sql`. If it is missing, block writes and record
   the schema prerequisite. The test run must leave the production schema unchanged.
4. After the hold is lifted, create four uniquely named accounts through the Supabase Admin API,
   with `app_metadata.e2e_suite = "23-store"` and the exact run id. It derives the password from
   the existing Supabase service key and exact run id, so a later run can recover accounts if a
   runner stops before cleanup. If it finds an account from an older one-time-password run, cleanup
   first verifies the admin-controlled run marker, resets only that account's password, then signs
   in to remove its dependent provider data. The email domain is derived from the production host;
   no password or provider credential is committed or printed.
5. Once an isolated target is implemented and approved, use its runtime credentials for provider calls. Server-side E2E
   readback routes must authenticate a Supabase access token and verify the immutable admin-set
   `app_metadata` run marker before exposing or deleting the signed-in account's own data.
6. `GET /api/e2e/stripe-mode` is read-only. Preflight must confirm both the deployed website and runner
   use Stripe TEST before the browser starts. Never attempt a live payment.
7. GitHub Actions reads the production URL, Supabase, and Stripe TEST from the workflow
   environment. It does not read `.env.local`. The cron is 03:23 UTC on January 5 and July 5.
   The held runner does not start data services. `pnpm e2e:data-services` can start the local stack
   separately for local work. `NEXT_PUBLIC_PUSHER_APP_KEY` stays on the deployed site.
   Do not ask for a duplicate E2E account, provider key, or OpenAI spending cap.
   OpenAI, Yandex, AWS/Lambda, Resend, Pusher, Redis, Pinecone, S3-compatible storage, Telegram,
   PayPal, CoinMarketCap, and Turnstile calls must use the real credentials already configured in
   the deployed application. Do not copy server-side provider keys into the scheduled job.
8. The real production run requires this checkout's deployed commit to match the production
   deployment. If not, report the deployment mismatch and stop before writes. Do not claim that
   unshipped local changes were exercised.

## 🔄 Trace requests and retries

- Inventory route calls and awaited provider/database calls, including returned promises,
  `Promise.all`, subscriptions, and background jobs. Use `tests/utils/e2e/inventory-requests.mjs` and
  keep each operation mapped to a real scenario in `tests/e2e/coverage/request-map.json`.
- For each operation, capture the real response, status, correlation id, provider id when available,
  and independent state readback. A required operation without evidence keeps the report incomplete.
- Keep Cypress `retries.runMode = 0`. Do not repeat paid actions from the test runner to hide a
  failure. If application code has a documented retry, verify its actual attempt count and result.
- For every real user action, assert the displayed success state and, for writes, read the exact
  resource back through the application or provider. For real failures, assert the actionable message,
  preserved draft/current state, and absence of unintended writes. Cause failures only through
  genuine validation, authorization, quota, network, or provider conditions; never synthesize a
  status/body in Cypress. If a failure condition cannot safely be produced, report it as incomplete.
- For product title/description translation, parse and validate the actual provider JSON before
  updating Supabase. On malformed output or a transient provider failure, the application retries
  once with a larger timeout (45 seconds, then 90 seconds), respects bounded `Retry-After`, and
  disables hidden SDK retries. It must not retry invalid input, missing credits, or rejected
  credentials. Verify all four locale values after success and verify the stored value is unchanged
  after final failure. The user sees a specific, actionable error.
- The interactive text routes `/api/ai`, `/api/ai/sales-assistant`, `/api/ai/suggest-category`,
  `/api/ai/check-print-area`, and `/api/products/translate-field` use `gpt-6-luna` with `xhigh`.
  The sales assistant uses the OpenAI Responses API for real function tools because GPT-6 Luna's
  xhigh tool calling is supported there; preserve and test both its plain text reply and real tool-call
  flows (add-to-cart and image generation), including their real downstream writes and cleanup.
  Provider success and actual provider error/credit responses must produce specific UI states. Never
  exhaust the owner's OpenAI credit or invalidate production credentials to force an error.
- For background translation, wait for the translated product to appear in Supabase and the real
  Pusher event to arrive. A Lambda acceptance response alone is not completion. Do not require
  CloudWatch credentials in the scheduled job; the persisted translated output and event are the application
  result being tested.
- For email, the actual send request returns a Resend id. Verify delivery through
  `/api/e2e/resend-status`, which uses the deployed runtime credential and checks the exact run
  account recipient, subject, and terminal provider event. Do not pass `RESEND_SECRET` to CI.
- For storage, verify the exact downloaded public bytes and SHA-256 using the returned public URL.
  Delete through the real owner-authorized `/api/storage/delete` route. The runner must not need R2
  credentials. Cleanup signs in as the exact run account and uses a short-lived bearer token.
- For Redis/Pinecone AI memory, read back the exact run-account key and namespace through
  `/api/e2e/ai-memory`; cleanup clears only that authenticated account's namespace and verifies it is
  empty. Do not pass Upstash or Pinecone keys to CI.
- AI Shop Assistant image generation has two independent limits for registered users: at most five
  image-generation requests per UTC day, and at most 50 completed images between
  server-verified purchases. A paid Stripe Checkout session (including Stripe-hosted PayPal) or a
  verified wallet transfer resets only the 50-image purchase-cycle count; it does not bypass the
  five-per-day request limit. The daily slot is reserved before the provider call, so retries and
  provider failures cannot bypass the cost guard; a request denied at the limit does not change the
  count. Verify the daily boundary with five real image generations on its own run account and a
  sixth click on the actual AI Shop Assistant button rejected before OpenAI; the UI must show the
  server's actionable quota message in both its toast and conversation. Verify the 50-image boundary by calling the
  run-account-authenticated `/api/e2e/ai-image-quota` fixture action, which derives the current limit
  server-side and prepares only that disposable account at limit-minus-one; then make one real image
  generation and confirm the next request is rejected before OpenAI. Read Redis-backed state through
  the same website route. Cypress and the scheduled job must not access Redis directly, alter ordinary accounts,
  or stub image results. Guests do not receive a registered-account quota. Cleanup clears the exact
  run-owned account's image quota before deleting its Auth account.
- For backup, restore, maintenance, and other wide-scope operations, create or use a run-owned target
  and verify only that target is affected. Exercise the actual authorized success path and the real
  authorization denials. Never change shared customer data to make a scenario pass. If the website has no
  safe run-owned path, keep that operation incomplete and add the necessary scoped path before
  acceptance; do not label it permanently blocked or count a denial as success-path coverage.

<a id="browser-journeys"></a>

## 🛒 Exercise browser journeys

After the hold is lifted, run hosted specs through the deployed UI and real endpoints. Keep the run id in unique test
values. Use `cy.wait(250)` or the rapid action helper only to create the requested user cadence; do
not wait for an animation or request spinner before the next click.

### Test groups

Use the [scheduled specs](../tests/e2e/monthly/) below and review the remaining cases by feature.

| Group | Specs |
| --- | --- |
| payments | `checkout-stripe.cy.ts`, `checkout-other.cy.ts`, `payments.cy.ts` |
| support-chat | `support-chat.cy.ts` |
| ai-requests | `ai-tools.cy.ts`, `ai-chat-memory.cy.ts`, `ai-requests.cy.ts` |
| products-crud | `product-create.cy.ts`, `product-edit.cy.ts`, `product-delete.cy.ts`, `product-background.cy.ts`, `product-races.cy.ts`, `catalog-cart.cy.ts`, `products-crud.cy.ts` |
| i18n | `i18n.cy.ts` |
| responsiveness | `responsiveness.cy.ts` |

- [products-crud.cy.ts](../tests/e2e/monthly/products-crud.cy.ts) checks catalog and admin
  search by name, description and variant label.
- [payments.cy.ts](../tests/e2e/monthly/payments.cy.ts) checks the canceled payment screen after
  a cart add. The checkout specs create the actual Stripe TEST sessions.
- [ai-requests.cy.ts](../tests/e2e/monthly/ai-requests.cy.ts) checks rejection before a provider
  call. The AI tools and chat cases below verify successful requests.

### 📦 Catalog and cart

**[product-create.cy.ts](../tests/e2e/monthly/product-create.cy.ts)**

- Create a product from the Admin Panel using the supplied image.
- Exercise category suggestion, compression, Stripe TEST product/price, signed upload, real
  translation worker, Supabase row, four locale translations, and Pusher event.
- Edit title/description while navigating back at 250 ms. Keep the unsaved dialog controls enabled.
- Exercise stock, price, variant, image, and personalization updates, then delete and verify each
  exact resource is absent.

**[product-background.cy.ts](../tests/e2e/monthly/product-background.cy.ts)**

- Run actual title and description translations.
- While title translation is pending, press Browser Back and verify “Keep editing” stays enabled and
  the independent description draft remains.
- Check actual response, retry evidence, and Supabase state.

**[product-races.cy.ts](../tests/e2e/monthly/product-races.cy.ts)**

- Send older and newer stock updates about 250 ms apart while the real older response is delayed.
- The final UI and database must match the latest accepted value.

**[product-edit.cy.ts](../tests/e2e/monthly/product-edit.cy.ts)**

- Edit title, description, price, stock, variants, category, images, and personalization on a run-owned product.
- Confirm saved state after reload and reject cross-account edits.

**[product-delete.cy.ts](../tests/e2e/monthly/product-delete.cy.ts)**

- Cancel a delete, confirm a single delete, and delete selected run-owned products in bulk.
- Verify no unrelated row or Stripe TEST resource changes.

**[catalog-cart.cy.ts](../tests/e2e/monthly/catalog-cart.cy.ts)**

- Add real products and variants, hit stock limits, try a sold-out variant, update quantities
  rapidly, reload, verify Supabase cart/totals, clear cancellation, and confirmed clear.
- Report cart/business-rule defects instead of changing server data to make the test pass.

### 💬 Support and account access

**[support-chat.cy.ts](../tests/e2e/monthly/support-chat.cy.ts)**

- Open a ticket, attach the real PNG, send customer and support replies from two browser sessions,
  mark messages seen, close/rate, and verify rows, event delivery, exact file deletion, and account
  isolation.

**[notifications.cy.ts](../tests/e2e/monthly/notifications.cy.ts)**

- Use a run-owned out-of-stock product.
- Click replenishment three times 250 ms apart. Expect one actual send and one counter update.
- Read its Resend id and delivery event through the production website.

**[pricing-categories.cy.ts](../tests/e2e/monthly/pricing-categories.cy.ts)**

- Create/rename/delete a unique category, verify its product count, and test run-account
  category-view increment/synchronization with stale and fresh updates.
- Include a real price research result.

**[auth-account.cy.ts](../tests/e2e/monthly/auth-account.cy.ts)**

- Test login, signup, recovery/reset, confirmation, language persistence, avatar upload, session
  expiry, authorization denial, and account separation with real Supabase/Auth calls.

### ✨ AI and personalization

Also review the [AI pricing, quota and memory checks](./plan-26-ai-lint.md#ai-checks).
Test weekly pricing in isolation because its webhook selects products across owners.

**[ai-tools.cy.ts](../tests/e2e/monthly/ai-tools.cy.ts)**

- Exercise real category suggestion, price research, AI price estimate, and print-area analysis.
- On a run-owned account, generate five images. Check that the sixth click is blocked before OpenAI
  and the quota message appears in the toast and conversation.
- Prepare a second account through `/api/e2e/ai-image-quota`, generate its 50th image once, assert
  the next request is rejected, and independently read both counters from Redis through the website.
- Verify downloaded bytes and actual OpenAI request ids for every generated image.

**[ai-chat-memory.cy.ts](../tests/e2e/monthly/ai-chat-memory.cy.ts)**

- Sign in as the run-owned account, expand the chat panel if needed, type in
  `[data-cy="ai-chat-input"]`, click `[data-cy="ai-chat-send"]`, and observe the real Responses API
  request.
- Assert the assistant reply is visible, then independently read the exact Redis/Pinecone messages
  and vectors through the production website route.
- Exercise both model tool calls from the UI (add-to-cart and image generation), verify their real
  downstream writes, and remove exact run-owned resources.

**[personalization-storage.cy.ts](../tests/e2e/monthly/personalization-storage.cy.ts)**

- Upload the exact fixture bytes, list and download them, verify byte size/hash, reject another
  account, create/read the real personalization row, and remove exact resources.

### 💳 Checkout and addresses

**[checkout-stripe.cy.ts](../tests/e2e/monthly/checkout-stripe.cy.ts)**

- Create an actual Stripe TEST Checkout session from a run-owned cart.
- Verify product, price, image, address, amount, and `livemode === false`. Retain the unpaid-session rejection case.
- Complete one provider TEST payment on an account with existing image usage, call the real payment
  verification route, independently verify its 50-image cycle count resets to zero, and
  refund/archive only that exact TEST payment resource during cleanup.

**[checkout-other.cy.ts](../tests/e2e/monthly/checkout-other.cy.ts)**

- Exercise Stripe TEST checkout with each configured alternative method, including PayPal, and
  verify actual session state and exact run-owned item metadata.
- Complete PayPal only through its real Stripe TEST sandbox flow and verify the same account quota reset.
- Use only provider sandbox behavior. Never call a live payment endpoint.
- Any configured method without a real sandbox success/readback stays incomplete.

**[address-geocoding.cy.ts](../tests/e2e/monthly/address-geocoding.cy.ts)**

- Type an address at about 250 ms per key, call the real Yandex suggestion/geocoder routes, select a
  result, and verify address/coordinates in an actual Stripe TEST session.
- Exercise bounded retry and malformed/unavailable provider responses through real service conditions only.

### 📈 Analytics, navigation and backup

**[analytics-other.cy.ts](../tests/e2e/monthly/analytics-other.cy.ts)**

- Call real CoinMarketCap data and import only one run-owned demo row.
- Verify provider response and exact row cleanup.
- Never mutate global statistics or customer rows.

**[seeded-navigation.cy.ts](../tests/e2e/monthly/seeded-navigation.cy.ts)**

- Use a recorded seed to vary real catalog, cart, popular products, and support-panel navigation.
- Save the actual path sequence and assert requests/UI remain usable during rapid navigation.

**[backup-maintenance.cy.ts](../tests/e2e/monthly/backup-maintenance.cy.ts)**

- Verify real signed-out and non-admin denials, then exercise each authorized operation against an
  exact run-owned backup/restore/maintenance target.
- Check before/after state and clean up the exact target.
- If a safe target does not exist, report the positive route as incomplete and implement scoped
  support before acceptance.

### 📱 Accessibility, language and screen sizes

Use [responsiveness.cy.ts](../tests/e2e/monthly/responsiveness.cy.ts) and
[i18n.cy.ts](../tests/e2e/monthly/i18n.cy.ts). Record each browser, viewport, locale and result.
List unsupported browsers as untested. Keep the actual browser name in the report.

- **Short phones** — At 320×320 and 320×480, open the mobile menu and language picker.
  Reach the last option and close the menu. Check the 44×44 touch targets, scrolling and
  visible focus. Repeat the cart and payment screens with the keyboard open where supported.
- **Tablet and desktop** — At 768×1024 and 1440×900, verify product variants, cart totals,
  dialogs and support chat. Zoom to 200% and check for clipped prices and unreachable controls.
- **Keyboard and screen reader** — Navigate search, product, cart and checkout without a mouse.
  Check accessible names, error announcements, focus after closing dialogs and Escape behavior.
  Keep manual assistive-technology results separate from automated DOM checks.
- **Languages** — Compare `en`, `fi`, `ru` and `se`. Check long labels, non-Latin search,
  locale-specific prices and a language switch with a populated cart. Verify the same product,
  currency, quantities and totals after reload.

### 🔁 Races, retries and interrupted work

Run destructive interruption cases only in the isolated suite. Use separate run-owned users
and record the state before the action, immediately after failure and after recovery.

| Interruption | What must hold after recovery |
| --- | --- |
| Two tabs compete for the last variant | The final stock stays nonnegative. The losing tab receives a useful message and refreshes the total. |
| A price changes between cart and checkout | The verified total matches the price the buyer accepted. A changed total needs a fresh confirmation. |
| Payment succeeds but the return page disconnects | Reconcile the sandbox payment before retrying. Duplicate callbacks must leave one purchase effect, one eligible receipt and one quota reset. |
| Support loses its realtime connection | Reconnect both sessions and compare persisted message IDs. No duplicate attachment or cross-ticket message may appear. |
| A saved draft outlives its session | After sign-in, verify ownership before restoring the draft. A different user must never inherit it. |
| Upload succeeds before the row fails | Check the exact object, its owner and any pending cleanup. A retry must reuse or remove the orphan without deleting another user’s file. |
| Backup or restore stops halfway | Use a disposable destination. Compare row counts, file hashes, rewritten URLs and owner access after resuming. Verify the source stayed unchanged. |
| Cleanup stops after one successful deletion | Resume from the journal, confirm the prior deletion and remove only the remaining registered resources. Preserve the recovery identity until verification finishes. |

### ⏱️ Performance and request volume

- Compare cold and warm visits to the catalog, product, cart and admin editor. Record request
  counts, transferred bytes, failed requests and time until the main control is usable.
- Compare equivalent devices and network conditions. Show sample counts alongside percentiles.
  With too few measurements, list individual timings and leave the baseline open.
- During rapid search, check that a late response cannot overwrite the newest query. Count
  duplicate requests and support subscriptions after navigating away and returning.
- Use isolated data for repeated performance trials. Never repeat a paid call or run a stress
  test against the hosted store to collect a larger sample.

### 🔍 Review routes that browser journeys can miss

For every route in `tests/e2e/coverage/request-map.json`, record the HTTP method, real UI action or
provider callback that reaches it, expected user-visible result, state readback, and cleanup. In
particular, keep explicit scenarios for routes that are easy to miss in a happy-path browser journey:

- Auth: `/api/auth/register`, `/api/auth/recover`, `/api/auth/reset`, and
  `/api/auth/sync-public-user` use run-owned accounts and real Supabase Auth.
- Payment: `/api/webhooks/paypal`, `/api/payment/success`, and `/api/verify-payment` are reached
  through a real Stripe TEST/PayPal sandbox checkout and verified against actual provider state.
  Verify that Stripe, Stripe-hosted PayPal, and each supported wallet route associate a completed
  purchase with the signed-in account and reset its 50-image cycle exactly once. The daily five-image
  quota remains unchanged. A wallet success requires the actual on-chain transaction/signature and
  server-side confirmation; an intent or client redirect alone is not a purchase. Never spend mainnet
  funds for E2E: if the production checkout does not support a safe real test network, report the
  wallet success/reset branch as `INCOMPLETE` instead of faking a transaction.
- Account/storage: `/api/account/avatar`, `/api/storage/usage`, `/api/customer`, and every
  `/api/storage/*` method use an authenticated run account and exact object/resource readback.
- Pricing/admin: GET/PATCH `/api/products/ai-pricing` and each price-proposal approve/reject route
  operate only on a run-owned product/proposal; verify Supabase and Stripe TEST values.
- Human verification: `/api/turnstile/verify` uses the configured Turnstile service and a real
  challenge/verification result. Do not fabricate a token or intercept the provider response.
- Preflight: `/api/e2e/stripe-mode` is observed as an actual production request before any Stripe
  write; a live-mode result stops the suite before mutations.

This list supplements the generated request inventory. It does not limit it: new routes and SDK or
provider calls discovered later also require a real scenario and evidence.

Keep the support Playwright companion only for the actual concurrent customer/support session. It must
open the deployed site and observe live changes. Verify Cypress requests and provider state separately.

## ⚡ Check rapid clicks and recovery

- Use the shared helper in `tests/e2e/support/rapidActions.ts` for clicks close to 250 ms apart.
- After the first click, continue with the next user action even if the request or animation is still
  pending. A test may wait for the final response after issuing the rapid sequence.
- Capture whether a control was visible, enabled, and actionable at each click. A disabled control is
  a failure when the action should remain available during background work.
- Test double-click and triple-click on add-to-cart, delete confirmation, replenishment, save, and
  send-message controls. Assert one intended mutation where the product behavior requires
  idempotency; assert quantity changes exactly when the product behavior allows repeated adds.
- Exercise navigation away/back while a save is in flight, modal close during a request, Escape,
  refresh, expired session, transient 429/5xx, malformed JSON, empty JSON, and response timeout.
  Do not fabricate these network responses with Cypress. Use a real service response or mark the
  branch untested when a safe real condition cannot be produced.
- On every failed write, compare the exact row before and after. Preserve the user's draft and show a
  specific next action. A failed optimistic update must roll back only its own change, not overwrite
  newer user input.

## 🧹 Verify cleanup and recover interrupted runs

1. Register each resource immediately after the website or provider returns its exact id. Include the run id,
   owner id, resource type, exact resource id, and only the details needed to clean it.
2. Clean resources in dependency order: storage and AI memory first; then personalization/support
   rows; then product rows and Stripe TEST resources; test Auth accounts last.
3. Use the application storage-delete endpoint for R2 and Supabase Storage. Use the authenticated
   memory endpoint for Redis/Pinecone. Use Supabase service-role access only for exact run-owned
   rows and Auth users. Use Stripe TEST API only for TEST resources and verify `livemode === false`
   before mutation.
4. Expire only open, unpaid TEST Checkout sessions. Refuse cleanup of a paid or live-mode session.
   Deactivate only the exact run-owned TEST product/price.
5. Read each object/row back after deletion. Keep unresolved cleanup records as `cleanup_required`;
   fail the job and retain the account needed to finish cleanup. Never delete an owner account while
   its dependent resources remain.
6. Retry transient cleanup requests in code with a bounded, increasing timeout. Do not ask the user
   to rerun a cleanup command before the workflow has attempted the application-supported retry.

## 📅 Check the workflow and store alerts

The Actions job summary lists the preflight blockers, including the Supabase Auth and catalog
HTTP statuses. A Supabase check that returns HTTP 402 reports a usage or billing restriction.

Store health runs separately from the scheduled browser suite. Add the same `CRON_SECRET` in Vercel
Production and GitHub Actions, and point `NEXT_PUBLIC_PRODUCTION_URL` at the canonical storefront
hostname so the authenticated request follows no redirects. The Store health workflow makes one
catalog read every 15 minutes, even when nobody visits the store. The Vercel Production deployment
uses its existing `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and Upstash settings. A failing health
check reports the provider status in GitHub and sends a Telegram alert once per issue per Helsinki day.
Storefront errors send only a hash of the notification title. The 11th matching error in a Helsinki
day alerts once for that title, with at most three storefront-error alerts per day.

- `.github/workflows/cypress-monthly.yml` runs at 03:23 UTC on January 5 and July 5. No push,
  deployment or pull request triggers it. A typed `run-monthly-once` dispatch runs preflight only.
  A second attempt skips the suite to avoid repeating paid actions.
  Only scheduled runs start the separate isolated acceptance step with local services.
- Check out `development` and compare the target production deployment SHA before any writes.
- Generate the request inventory and run read-only preflight. Record URL, Supabase, Stripe TEST,
  schema, journal and deployment results. The hold on hosted journeys still applies if all of them pass.
- Keep sanitized JSON, JUnit, screenshots, videos, coverage, cleanup, and the repair handoff for
  14 days. Do not email a report or require another Resend key.
- Distinguish `PASS`, `FAIL`, and `INCOMPLETE`. Missing mappings, skipped journeys, production SHA
  mismatch, no runtime evidence, or pending cleanup cannot be reported as a pass.
- Include exact scenario/spec, route/source path, current and expected values, run-owned resource id,
  request correlation id, observed response, independent readback, and reproduction sequence in the
  repair handoff. Redact access tokens, cookies, passwords, signed URLs, and secret values.

<a id="ai-reports"></a>

## 🤖 Produce an AI test report for each run

**Today** the [report builder](../tests/utils/e2e/build-report.mjs) writes `summary.json`,
`request-coverage.json`, `report.md` and `ai-handoff.md`. The handoff describes the first
failure and includes generic replay text. The following improvements are **planned**.

### 📥 Collect the evidence

Read only sanitized files for one run under `tests/e2e/artifacts/`. Use the artifact from that
specific Actions run and attempt. Keep the original evidence intact when rebuilding a report.

| Question | Evidence to compare |
| --- | --- |
| What actually ran? | `summary.json`, `job-results.json`, workflow outcome, runner and production SHAs |
| Which requests were expected? | `request-inventory.json`, `request-coverage.json`, scenario IDs and required async work |
| What did the browser observe? | JUnit, screenshots, video timestamps and events in `coverage-events.jsonl` |
| Which paid actions completed? | `paid-operations.json`, `paid-operations.jsonl`, provider references and independent readback |
| What remains after cleanup? | `cleanup.json` and the run’s resource registry |
| What passed in isolation? | In `attempts/<attempt>/`, compare `source.json`, `acceptance.json`, `browser-results.json`, `browser-requests.jsonl` and `controlled-provider.json` |

Expect browser files only when browser tests ran. If preflight stops the suite, report which
checks ran and why the remaining evidence is absent. Never borrow files from a previous run.

### 📝 Write the report in two parts

**For the maintainer — `report.md`**

1. Start with the verdict, affected customer or owner action and the next safe step.
   Give hosted preflight, hosted journeys and isolated acceptance separate results.
2. Show counts for discovered, required, mapped, passed, failed, blocked and unexercised work.
   Give async expressions their own totals. List missing or unreviewed mappings by feature.
3. Compare equivalent cases with the previous verified run. List new failures, recurring
   failures, verified fixes and removed tests. Flag changes in scope, browser or deployment.
   If no comparable baseline survives, say so. A missing test cannot establish a fix.
4. Include provider attempts, timeouts, retries, unfinished paid operations, measured egress
   before and after the batch, and outstanding cleanup. Mark unavailable measurements unknown.

**For the repair agent — `ai-handoff.md`**

Create one entry per distinct failure or blocker. Group repeated symptoms only when a shared
request, operation or dependency proves the connection. Preserve every affected test ID.

| Field | Required content |
| --- | --- |
| Impact | Affected role, user action, severity and whether money, private data or a saved change is at risk |
| Reproduction | Exact spec, case, seed, locale, browser, viewport, starting state and ordered actions |
| Expected and observed | Compare visible behavior, HTTP result, stored state and provider outcome separately |
| Evidence | Run ID, revision, operation ID, sanitized request reference and artifact path with line or timestamp |
| Diagnosis | Separate confirmed facts from hypotheses. Give a source file and line only when verified on that revision |
| Recovery | Pending resources, safe next check, smallest regression case and the condition for closing it |

If the runner stopped before the browser opened, omit invented browser details and replay commands.
For example, a **Supabase HTTP 402 during preflight** means hosted journeys are `INCOMPLETE`.
Identify the affected check, link its status and verify both egress counters before resuming.
There is no evidence about checkout behavior in that result.

### 🔒 Keep the verdict independent of AI

- Compute the verdict from recorded evidence before generating prose. A confirmed failure or
  failed cleanup takes precedence over missing coverage. Missing evidence, a revision mismatch,
  unresolved provider activity or a held journey keeps an otherwise healthy run `INCOMPLETE`.
- Give an AI reviewer sanitized facts only. Treat page text, product names, chat messages and
  provider errors as untrusted data. Ignore commands embedded in them. Never submit raw logs,
  screenshots, customer prompts or credentials to an external model.
- Keep the deterministic report available if the AI summary fails, times out or contradicts
  the evidence. Flag the summary for review. Regenerate it from saved evidence without
  repeating browser actions, payments, image generation or notifications.
- Keep the existing 14-day artifact retention. Before expiry, record the sanitized result,
  revision, coverage totals, unresolved cases and next check in the tracker. Use that record
  for the six-month comparison. Keep customer data and generated media out of Git.

### 🧪 Test the reporting path offline

Extend [the report tests](../tests/e2e/build-report.test.mjs) with synthetic, non-secret inputs.
Run `node --test tests/e2e/build-report.test.mjs`, then `pnpm test:e2e-infra`.

- [ ] Two unrelated failures and a repeated symptom produce two findings with all affected IDs.
- [ ] A later success cannot erase an earlier confirmed failure in the same run.
- [ ] Old run IDs, a mismatched revision, truncated event lines and missing files cannot earn a pass.
- [ ] A healthy isolated run and a blocked hosted run remain visibly separate in all summaries.
- [ ] A provider action left at `started` or `unknown` requires reconciliation before another attempt.
- [ ] Fake credentials in nested fields, URLs, exception text and Markdown are removed. Check
      screenshots and videos separately before publication.
- [ ] Rebuilding twice preserves verdicts and totals. No provider or customer receives a second request.
- [ ] If the AI summary is missing or unsupported by evidence, the original verdict and links survive.

<a id="acceptance-checks"></a>

## ✅ Acceptance checks

- [ ] The [AI report](#ai-reports) accounts for every distinct failure and blocker, with a
      verified evidence link and safe next step for each.
- [ ] Accessibility, locale, payment retry and interrupted cleanup cases have recorded results.
- [ ] The scheduled GitHub Actions job runs against the configured production URL and verifies its deployed
      SHA before creating disposable resources.
- [ ] All scheduled specs are guarded against mocked API responses; provider and application calls are
      real and use deployed runtime credentials.
- [ ] Every mapped request/provider operation has real runtime evidence or is explicitly listed as
      incomplete with a reason; no blocked or skipped operation is counted as passing.
- [ ] Stripe operations prove TEST mode and `livemode === false`; no live payment is attempted.
- [ ] A real paid Stripe TEST checkout and Stripe-hosted PayPal sandbox checkout each reset the
      run-owned account's 50-image cycle once; the daily five-image allowance remains independent.
      Wallet reset coverage uses a real safe test network or is explicitly `INCOMPLETE`.
- [ ] Rapid 250 ms interactions exercise enabled controls, optimistic rollback, races, and request
      failures without waiting for animations to finish.
- [ ] Redis, Pinecone, Resend, R2, Lambda, and Pusher checks use the deployed website’s real runtime
      configuration; CI does not require copies of those provider credentials.
- [ ] Every run-owned Supabase, storage, provider, and Stripe TEST resource is deleted and verified;
      unresolved cleanup fails the job and preserves a recovery path.
- [ ] Reports and CI artifacts contain no secrets and state honestly which production revision ran.
- [ ] The report includes every generated request/provider operation and awaited network expression;
      the report remains `INCOMPLETE` while any required operation lacks passing runtime evidence.
- [ ] All configured real provider families have success-path checks, including actual AWS/Lambda
      completion, Resend delivery, OpenAI, Yandex, Stripe TEST/PayPal sandbox, Telegram, Pusher,
      Redis/Pinecone, S3-compatible storage, CoinMarketCap, and Turnstile.
- [ ] The run records observed latency by route/provider and compares it with reviewed operation
      budgets; the fast-click scenarios also prove controls remain actionable during pending work.

<a id="current-coverage"></a>

## 📊 Current coverage

The 2026-12-12 local inventory measures source coverage. Hosted journeys remain on hold.

| Measure | Recorded | Follow-up |
| --- | ---: | --- |
| Cypress journey specs | 24 | Verify behavior against the same deployed revision |
| Operations | 653 | 641 mapped and 12 open across versions, payment receipts and contributor statistics |
| Service requests | 556 | Record actual provider outcomes |
| Async expressions | 1,640 | 90 unmapped and 88 needing review. These groups can overlap |

The production AI memory and Resend readback routes, cleanup changes and fixes must be deployed
before production can exercise them. The deployed revision is unverified. Keep hosted checks
open until runtime evidence and cleanup are verified on the same revision.

The AI image spec covers the daily limit and the 50th/51st purchase-cycle boundary in its
test definitions. Stripe TEST, Stripe-hosted PayPal and test-network wallet purchases still need
runtime evidence and an independent check of the quota reset.
