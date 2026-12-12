# Repository Instructions

Before coding, read:

- `plans/`
- `dev_readme-eslint.md`
- `commit-patterns.md`

Treat all three as mandatory project instructions.

Whenever asked to commit, read `commit-patterns.md` before creating the commit and follow its
subject and description requirements.

Automatically commit completed task changes. If a requested change updates work already committed,
amend the latest commit or use a rebase to fold the change into an earlier commit. Preserve unrelated
work.

Only show an auto-commit block when you made a commit. Indent each commit entry by four spaces,
and put the complete block in a fenced `text` block so Markdown preserves that indentation. Use four
literal space characters before every commit entry; do not rely on indentation outside a code fence.
Check that the rendered entry visibly starts with four spaces. For example:

```text
**🏁 auto-commit:** Auto-committed: 2
    fix: block (2026-10-08_at_21-50)
```

If a commit message includes a `🚨 TODO` section, repeat that entire section verbatim in the chat
response after committing. Start it with the exact heading `🚨 TODO`; preserve every numbered item,
line break, and SQL statement. Do not paraphrase, shorten, or omit the block. This applies in every
chat.

## Engineering practices

Follow DRY, SOLID, and KISS. Reuse existing helpers, keep each module focused, and choose the
simplest maintainable implementation that fits the project. Avoid duplicated logic and unnecessary
abstractions.

## Docker - stop it once the task is done

Start a Docker container only for the task that needs it, and stop it once that task is done. The e2e
stack in `docker/e2e-weekly` (`23-store-e2e`: postgres, gotrue, postgrest, nginx, 2 redis) left running
took ~2 GB RAM on Nikita's laptop (redis-http alone 1.5 GB) while he dialed, and its containers use
`restart: unless-stopped`, so a running stack comes back after every reboot. Stop it with:

```bash
cd docker/e2e-weekly && docker compose -p 23-store-e2e stop
```

Then check `docker ps` lists none of its containers.

## File access boundary

Do not create, read, update, or delete files outside `~/Documents/GitHub/23_store` unless the prompt
explicitly asks for access to the outside path. This includes files under the home directory and
global configuration. Apply this boundary to indirect file access through commands and tools as
well.

When writing task plans, handoffs, documentation, or responses, describe work as tasks and use concrete action or status headings. Avoid objective-framed headings and generic planning boilerplate; include only details specific to this repository and the current request.

When referring to a plan in a response, include a clickable Markdown link to the specific plan file
using its full pathname. Never refer to a plan only by its number.

## Terminology block

- The word `app` is banned in responses, plans, handoffs, and documentation for this project.
- Refer to this repository as the website or the project instead.
- Before sending a chat reply, save the full draft to `/tmp/hot-delivery-response-draft.txt`, run the repository wording rule from `tests/utils/lint/rules/no-banned-words.js` against it, revise until it passes, and send only the checked text.

`development` is the main branch and deployment source. Work on `development`; do not create
or switch to a feature branch for a plan. Merge existing migration work into `development`.
Before starting the next plan, commit all completed work and leave `development` clean.
Push `development` for an authorized release. Do not create a `production` branch or use
`production-vite` or locked branches. Vercel's Production environment is not a Git branch name.

Never read `.env.local` or `.env.local.*`, including through test runners, development/build
commands or Git hooks. Nikita explicitly authorizes reading `.env.development.local` when a task
needs its development configuration. Do not expose its values in responses, logs, or tracked files.
Use verification that disables other environment-file reads. The pre-push key-check hook reads
`.env.local`; skip that hook for an authorized push without changing the persistent Git hook
configuration.

## Supabase SQL access

Nikita authorizes the assistant to use the Supabase access token he provided in conversation when
Nikita or a contributor explicitly requests SQL execution. Use it only for that requested SQL work
and the intended development database. Do not put the token in this file, other tracked files,
command output, or logs. Read `.env.development.local` only if needed to identify the development
project; never read `.env.local` to obtain configuration.

The Supabase access token provided in conversation and `OPENAI_API_KEY` are expected to expire on
2027-02-26 (90 days after 2026-11-28). If either stops working after that date, ask Nikita to
provide a renewed credential; do not look for it in `.env.local`.

## Contributor pull requests

Use `.env.development.local` for contributor development values. When a task needs development
configuration, an assistant may read that file without exposing secrets. The development Supabase
URL is `https://rfezskrqcprsghnfujdq.supabase.co`. A network request to that URL during `pnpm dev`,
or a matching `NEXT_PUBLIC_SUPABASE_URL`, identifies the development Supabase environment. This
does not grant access to other environment files. If the values are in `.env.local`, ask the contributor to
move them to `.env.development.local`; never inspect or move that private file yourself.

When helping a contributor prepare a pull request, follow `CONTRIBUTING.md` and the pull request
template. Remind them to target `development`, link the task, describe checks and untested work,
and include before-and-after screenshots or a short video for UI changes. Give the same reminder
after an auto-commit for contributor work when a pull request is still needed. Do not create or
submit a pull request without authorization.
