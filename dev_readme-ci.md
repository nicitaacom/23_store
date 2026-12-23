# GitHub Actions checks

`.github/workflows/ci.yml` runs Quality and Storybook checks on `development` pushes and pull
requests. Those existing checks remain on pushes; the Plan 25 real-service Cypress suite runs only
twice a year or by an explicit one-time dispatch. `CI required` passes when
Quality and Storybook pass. `.github/workflows/chromatic.yml`
publishes visual snapshots separately, so a single push creates one CI run and one Chromatic run.

The Plan 25 Cypress workflow starts at 03:23 UTC on January 5 and July 5. It inventories source and
checks services before installing Cypress, creating fixtures, or opening a browser. A missing
`public.23_users` table means the configured project has no store schema or its REST schema cache has
not picked it up; the scheduled preflight records that and stops before browser actions.

Quality runs the repository-wide ESLint rules before type checking. The prior hard-rule failures in
backup naming and form state names were cleared; `pnpm lint` now completes with warnings only.

Storybook tests run directly through Vitest's Storybook project. The separate static build was
removed from CI because Chromatic performs its own build. `storybook/mocks/failureReporting.ts`
turns the first browser console error into a failing test and prevents the test runner's own error
report from producing another copy of the same error indefinitely. The first error is the useful
one to investigate.

The [scheduled workflow](./.github/workflows/cypress-monthly.yml) receives approved settings from
GitHub variables and secrets. Its production preflight is read-only. Hosted browser checks
remain on hold. The scheduled job also runs isolated acceptance with local services from
[Docker Compose](./tests/utils/e2e/docker/docker-compose.yml). A manual run only performs the
held checks. Keep positive backup and cleanup cases blocked until a separate database and storage
target is verified. Klarna needs an isolated provider target. Stripe checkout outcomes and
analytics still need passing browser evidence. Scheduled and manual runs collect evidence from `tests/e2e/artifacts/`. See the
[Cypress guide](./tests/e2e/dev_readme-cypress-weekly.md) for missing evidence and cleanup.
