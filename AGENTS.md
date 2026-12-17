# CLAUDE.md — 12-rule template

These rules apply to every task in this project unless explicitly overridden.
Bias: caution over speed on non-trivial work. Use judgment on trivial tasks.

## Rule 1 — Think Before Coding

State assumptions explicitly. If uncertain, ask rather than guess.
Present multiple interpretations when ambiguity exists.
Push back when a simpler approach exists.
Stop when confused. Name what's unclear.

## Rule 2 — Simplicity First

Minimum code that solves the problem. Nothing speculative.
No features beyond what was asked. No abstractions for single-use code.
Test: would a senior engineer say this is overcomplicated? If yes, simplify.

## Rule 3 — Surgical Changes

Touch only what you must. Clean up only your own mess.
Don't "improve" adjacent code, comments, or formatting.
Don't refactor what isn't broken. Match existing style.

## Rule 4 — Goal-Driven Execution

Define success criteria. Loop until verified.
Don't follow steps. Define success and iterate.
Strong success criteria let you loop independently.

## Rule 5 — Use the model only for judgment calls

Use me for: classification, drafting, summarization, extraction.
Do NOT use me for: routing, retries, deterministic transforms.
If code can answer, code answers.

## Rule 6 — Token budgets are not advisory

Per-task: 4,000 tokens. Per-session: 30,000 tokens.
If approaching budget, summarize and start fresh.
Surface the breach. Do not silently overrun.

## Rule 7 — Surface conflicts, don't average them

If two patterns contradict, pick one (more recent / more tested).
Explain why. Flag the other for cleanup.
Don't blend conflicting patterns.

## Rule 8 — Read before you write

Before adding code, read exports, immediate callers, shared utilities.
"Looks orthogonal" is dangerous. If unsure why code is structured a way, ask.

## Rule 9 — Tests verify intent, not just behavior

Tests must encode WHY behavior matters, not just WHAT it does.
A test that can't fail when business logic changes is wrong.

## Rule 10 — Checkpoint after every significant step

Summarize what was done, what's verified, what's left.
Don't continue from a state you can't describe back.
If you lose track, stop and restate.

## Rule 11 — Match the codebase's conventions, even if you disagree

Conformance > taste inside the codebase.
If you genuinely think a convention is harmful, surface it. Don't fork silently.

## Rule 12 — Fail loud

"Completed" is wrong if anything was skipped silently.
"Tests pass" is wrong if any were skipped.
Default to surfacing uncertainty, not hiding it.

# SuperBase² on top of Supabase

SuperBase² is built on top of the upstream `supabase/supabase` repo. The design goal is that nearly every sb2 feature lives in **new files** (under `apps/studio/routes/api/superbase2/`, `apps/studio/routes/sb2.tsx`, `apps/studio/components/interfaces/SuperBase2/`, `apps/studio/lib/superbase2/`, `docker/superbase2/`, etc.) so that `git pull` from upstream merges without hard conflicts.

Where new-file isolation isn't possible, the in-place modifications to upstream files are tracked in [`SB2_MODIFIED_FILES.md`](../SB2_MODIFIED_FILES.md) at the repo root. **Before adding sb2 logic to any existing upstream file, prefer extracting it into a new file under an sb2 namespace.** When you must edit an upstream file, update `SB2_MODIFIED_FILES.md` in the same change so future merges know to scrutinize it.

During upstream merges: files outside `SB2_MODIFIED_FILES.md` can almost always take-upstream safely. Files inside it require a real 3-way merge.

# Supabase Monorepo

pnpm 12 + Turborepo monorepo. Requires Node 26 (see `.nvmrc`).

## Structure

| Directory                | Purpose                                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `apps/studio`            | Supabase Studio/Dashboard — has its own `apps/studio/AGENTS.md` (see below)                                        |
| `apps/docs`              | Documentation site — Next.js app router, MDX (port 3001, served under `/docs`) — has its own `apps/docs/AGENTS.md` |
| `apps/www`               | Marketing website — Next.js, app + pages (port 3000)                                                               |
| `apps/design-system`     | Component demos — source of truth for Studio UI patterns (port 3003)                                               |
| `apps/ui-library`        | shadcn-style registry site for Supabase UI blocks (port 3004)                                                      |
| `apps/kb`                | Knowledge base — Astro — has its own `apps/kb/AGENTS.md`                                                           |
| `apps/learn`             | Courses site — Next.js + Velite (port 3007), early stage                                                           |
| `packages/ui`            | Shared UI components (shadcn/ui based) — `import { Button } from 'ui'`                                             |
| `packages/ui-patterns`   | Composite components — subpath imports, e.g. `ui-patterns/AssistantChat`                                           |
| `packages/common`        | Shared utils, telemetry constants, feature flags                                                                   |
| `packages/api-types`     | Generated platform Management API types                                                                            |
| `packages/pg-meta`       | SQL builders for Postgres introspection (`SafeSqlFragment`)                                                        |
| `packages/shared-data`   | Static data: pricing, plans, regions, error codes                                                                  |
| `e2e/studio`, `e2e/docs` | Playwright E2E tests                                                                                               |
| `supabase/`              | Local Supabase project: edge functions, migrations, config.toml                                                    |

## Common Commands

```bash
pnpm dev:studio              # run Studio dev server → http://localhost:8082
pnpm dev:docs                # run docs dev server
pnpm dev:www                 # run www dev server
pnpm dev:kb                  # run knowledge base dev server
pnpm test:studio             # Studio unit tests (vitest)
pnpm e2e                     # Studio E2E tests (playwright)
pnpm build --filter=studio   # build Studio
pnpm lint --filter=studio    # lint Studio
pnpm typecheck               # typecheck all packages
pnpm format                  # oxfmt write for {apps,packages,blocks,i18n} (check: pnpm format:check; other paths: pnpm exec oxfmt --check <paths>)
pnpm generate:types          # local DB types → supabase/functions/common/database-types.ts
pnpm api:codegen             # platform Management API types → packages/api-types
```

## CI & Generated Files

Every PR runs typecheck, lint, `oxfmt`, and typos checks, plus path-filtered test/build workflows, lint ratchets (warning counts cannot increase), and Tailwind token rules (`shadcn/*`).

Never hand-edit generated files: `packages/api-types/types/**`, `**/routeTree.gen.ts`, `**/__generated__/**`, `apps/docs/features/docs/generated/**`, `apps/www/.generated/**`, `supabase/functions/common/database-types.ts`, `apps/docs/content/_partials/access-control/scoped_pat_*.mdx` (`make -C apps/docs/spec generate.partials.access-control`).

## Conventions

- **UI & styling** — Import primitives from `'ui'` (`Button`, not raw `Button_Shadcn_`; check `packages/ui/index.tsx` first) and composed patterns from `'ui-patterns'`. Use Tailwind semantic tokens (`bg-muted`, `text-foreground-light`), never hardcoded colors.
- **Exports & language** — Named exports only (default exports only where a framework requires them; lint-enforced). Use U.S. English everywhere.
- **Public surfaces** — This repo is world-readable. Keep internal content out of code, comments, PRs, and issues: absolute production metrics (use percentages/ratios), internal vendor/legal/pricing/strategy detail, competitor names (protocol identifiers like user-agents are fine), private repo paths/symbols, and internal teammate names. Link Linear for internal context.
- **Comments** — Explain non-obvious _why_ (invariants, ordering constraints, or temporary workarounds with a Linear ticket ID) — never _what_, file headers, change/mock history, or scratchpad narration.
- **Dependencies & diff scope** — Use `"catalog:"` for shared workspace deps (add script tools to `devDependencies`, update the lockfile, remove unused deps). Keep diffs surgical: strip `console.log`s, isolate major dep bumps, and keep tooling version updates scoped to their own semantic boundary.

## Skills

`.agents/skills/` is the source of truth for conventions — load the relevant skill before working instead of guessing. (For docs **content** style, `apps/docs/style-guide/` is the source of truth applied by the docs skills.)

- `code-review` — read-only assessments and development-task readiness checks
- `copywriting` — any user-facing text, anywhere in the monorepo
- `react-hook-form` — writing or modifying any form code, anywhere in the monorepo
- `safe-sql-execution` — any code building or executing SQL against user databases or analytics logs
- `telemetry-standards` — PostHog events, `packages/common/telemetry-constants.ts`
- `api-types` — regenerating `packages/api-types` and verifying production OpenAPI drift
- `dev-toolbar-review` — `packages/dev-tools`, `packages/common/posthog-client.ts`, `packages/common/feature-flags.tsx`
- `turbo-scripts` — `package.json` scripts or `turbo.jsonc` tasks, `maybe-turbo`, caching, env
- `pm-the-docs` / `write-the-docs` / `edit-the-docs` / `ask-the-docs` / `review-the-docs` / `test-the-docs` — anything under `apps/docs` (see `apps/docs/CONTRIBUTING.md`)

## Studio

Before working on anything in `apps/studio`, read `apps/studio/AGENTS.md` — it maps Studio tasks to skills and covers Studio architecture, principles, and repo-specific traps.
