# SuperBase² — Modified Upstream Files

This document is the authoritative list of **original Supabase files that SuperBase² modifies in-place**, separate from the many new sb2-only files (which live under `apps/studio/routes/api/superbase2/`, `apps/studio/routes/sb2.tsx`, `apps/studio/components/interfaces/SuperBase2/`, `apps/studio/lib/superbase2/`, `docker/superbase2/`, etc.).

**Why this matters:** Almost all sb2 code is in new files and merges cleanly when you pull upstream Supabase changes. The files below are the only ones where take-upstream during a merge would silently drop sb2 functionality. **Scrutinize each of these during every upstream merge.**

---

## Core integration points (Studio)

| File                                                                        | What sb2 changes                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/studio/server.ts`                                                     | Calls `handleSb2Request` (`lib/superbase2/rewrites.ts`) before routing: `/api/platform/**` requests go to the sb2 handlers under `routes/api/superbase2/`, and SQL snippet (`content/*`) requests run in the project's snippets folder. Replaces the `next.config.ts` `beforeFiles` rewrites from the Next.js era. |
| `apps/studio/redirects.shared.ts`                                           | Self-hosted redirect table switches to `SB2_SELF_HOSTED_REDIRECTS` (`lib/superbase2/redirects.ts`) when `NEXT_PUBLIC_SUPERBASE2_ENABLED` is not `false`: legacy `/`, `/signin`, `/project/default/**` etc. go to the org home, since sb2 has no `default` ref.                                                     |
| `apps/studio/vite.config.ts`                                                | `NEXT_PUBLIC_SUPERBASE2_ENABLED` added to the unset-`NEXT_PUBLIC_*` fallback list so the browser bundle never references a bare `process.env`.                                                                                                                                                                     |
| `apps/studio/eslint.config.cjs`                                             | `lib/superbase2/auth-senders.ts` added to `FETCH_TYPE_BYPASS_EXCEPTIONS`, next to upstream's own `auth-senders.ts`.                                                                                                                                                                                                |
| `apps/studio/lib/constants/index.ts`                                        | `SUPERBASE2_ENABLED` flag.                                                                                                                                                                                                                                                                                         |
| `apps/studio/lib/api/self-hosted/query.ts`                                  | `executeQuery` takes an optional `ref` and connects to that project's database.                                                                                                                                                                                                                                    |
| `apps/studio/lib/api/self-hosted/util.ts`                                   | `getConnectionString` resolves the per-project database from the sb2 manifest (`manifest.ts`).                                                                                                                                                                                                                     |
| `apps/studio/lib/api/self-hosted/lints.ts`                                  | `getLints` takes an optional `ref` and runs the lints in that project's database (used by the sb2 `run-lints` route).                                                                                                                                                                                              |
| `apps/studio/lib/api/snippets.utils.ts`                                     | Reads the snippets folder through `snippetsDir()`, which returns the per-request project folder from `lib/superbase2/snippets-context.ts` (`<SNIPPETS_MANAGEMENT_FOLDER>/<ref>`) and falls back to `SNIPPETS_DIR`.                                                                                                 |
| `apps/studio/components/interfaces/App/RouteValidationWrapper.tsx`          | Bypass route validation when `SUPERBASE2_ENABLED`.                                                                                                                                                                                                                                                                 |
| `apps/studio/components/layouts/Navigation/LayoutHeader/LayoutHeader.tsx`   | Header gating around `SUPERBASE2_ENABLED`.                                                                                                                                                                                                                                                                         |
| `apps/studio/data/error-classification.ts`                                  | `jsonErrorBodySchema` accepts an error body of the form `{ error: { message } }` (the sb2 API routes' shape), so their messages reach toasts instead of a generic fallback. Lived in `data/fetchers.ts` `handleError` until upstream moved error parsing here.                                                     |
| `apps/studio/routes/_auth/sign-in.tsx`                                      | Self-hosted redirect target after Kong basic-auth: `/organizations` when `SUPERBASE2_ENABLED` (sb2 has no `default` ref) vs `/project/default` upstream.                                                                                                                                                           |
| `apps/studio/routes/project/$ref/settings/general.tsx`                      | Self-hosted redirect uses the current `:ref` instead of hardcoded `default` (sb2 is multi-project).                                                                                                                                                                                                                |
| `apps/studio/components/interfaces/ProjectCreation/ProjectCreationForm.tsx` | Panel description copy: in sb2 mode, says only Project name is used and the other fields are ignored. Lived in `apps/studio/pages/new/[slug].tsx` until upstream extracted the wizard into this component.                                                                                                         |
| `apps/studio/routes/project/$ref/settings/log-drains.tsx`                   | Renders the page header during the entitlement-check loading state too, to avoid a layout reflow flash.                                                                                                                                                                                                            |
| `apps/studio/package.json`                                                  | Adds `jose` (sb2 JWT minting) and `pg` / `@types/pg` dependencies.                                                                                                                                                                                                                                                 |
| `apps/studio/Dockerfile`                                                    | sb2 build-time `NEXT_PUBLIC_SUPERBASE2_ENABLED` / `NEXT_PUBLIC_GOTRUE_URL` and runtime `SUPERBASE2_GOTRUE_AUTH` in the `build` stage.                                                                                                                                                                              |
| `apps/studio/turbo.jsonc`                                                   | Declares the server env vars sb2 reads (`SUPERBASE2_*`, `SB2_AGENT_*`, `DASHBOARD_*`, …).                                                                                                                                                                                                                          |

## Per-project API route handlers

Upstream platform routes that sb2 makes project-aware (read `$ref`, target that project's database or containers). With `SUPERBASE2_ENABLED` on, the auth and storage ones are shadowed by the `server.ts` rewrite to their `routes/api/superbase2/` twins; the edits here cover the rewrite-off case.

**pg-meta:** `routes/api/platform/pg-meta/$ref/query/index.ts` uses `createSb2Handlers` with the `project` guard (validates `$ref` against the SB2 manifest, 404s unknown refs before any DB access) and passes `ref` to `executeQuery`. Upstream deleted the other pg-meta REST routes (tables, views, …); the frontend now only calls `query`.

**Auth (7 files):** `routes/api/platform/auth/$ref/{invite,magiclink,otp,recover}.ts`, `users/index.ts`, `users/$id/index.ts`, `users/$id/factors.ts`. Basic-auth guard plus the per-ref GoTrue client (`lib/superbase2/auth-client.ts`, `auth-senders.ts`) instead of `selfHostedSupabaseAdmin`.

**Storage (10 files):** `routes/api/platform/storage/$ref/buckets/index.ts`, `buckets/$id/index.ts`, `buckets/$id/empty.ts`, `buckets/$id/objects/{index,list,list-v2,move,public-url,sign,sign-multi}.ts`. Basic-auth guard plus the per-ref storage client (`lib/superbase2/storage-client.ts`); bucket listing logs and returns the storage error detail.

## Other modified files

| File                                   | What sb2 changes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docker/dev/docker-compose.dev.yml`    | Dev stack adjustments.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `docker/docker-compose.coolify.yml`    | Coolify deploy stack (SB2-only file; upstream has none): pre-merged `docker-compose.yml` + `docker-compose.superbase2.yml`, with the Kong gateway and baked-config init services Coolify needs. `DB_ENC_KEY: ${DB_ENC_KEY}` (env-driven instead of the upstream `supabaserealtime` literal) so the Realtime tenant-encryption key is rotatable via a Coolify env var. `db` also raises `max_connections`, `max_replication_slots` and `max_wal_senders` (per-project Realtime holds replication slots; override via `POSTGRES_MAX_*`). |
| `docker/utils/generate-keys.sh`        | Key generation for per-project secrets.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `README.md`                            | sb2 documentation at the top, upstream README below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `.gitignore`                           | sb2-specific ignores.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `.github/workflows/update-js-libs.yml` | Workflow tweaks.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `.claude/CLAUDE.md`                    | sb2 development rules.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

---

## Files NOT in this list but flagged during merges (safe)

These show up in `git status` during merges because of historical sb2 commits, but contain no current sb2 functional code:

- `apps/studio/lib/auth.tsx` — `fix(sb2): remove GoTrue auth, revert to Kong basic-auth only` (commit `97b12cd2d7`) reverted this to the plain upstream `alwaysLoggedIn={!IS_PLATFORM}`.
- `apps/studio/components/interfaces/SignIn/SignInForm.tsx` — same commit stripped the `SUPERBASE2_GOTRUE_AUTH` username/email login mode; no sb2 markers remain.
- `packages/common/gotrue.ts` — same commit removed `superbase2GotrueAuthEnabled()`; the file is unmodified from upstream.
- `apps/studio/lib/superbase2/runtime-config.ts` — deleted entirely by commit `97b12cd2d7`; do not expect this file to exist.
- `docker/superbase2/seed-admin.sh` — orphaned by the same revert and since deleted; do not expect this file to exist. The dashboard's only auth today is Kong basic-auth + app-layer `SUPERBASE2_AUTH`, not a GoTrue admin seed.

---

## How to regenerate this list

After an upstream merge, run from the repo root:

```bash
MERGE_BASE=$(git merge-base HEAD upstream-snapshot)
git log --no-merges --invert-grep --grep="^Merge" --name-only --pretty=format: \
  "$MERGE_BASE..HEAD" \
  | sort -u \
  | while read f; do
      [ -z "$f" ] && continue
      git cat-file -e "$MERGE_BASE:$f" 2>/dev/null && echo "$f"
    done
```

The output is the set of upstream files that sb2-prefixed (non-merge) commits have modified. Cross-check this list and update accordingly.

---

## Verification during upstream merges

For each file in this document:

```bash
# Did the merged tree drop sb2 markers?
git show <pre-merge-branch>:<file> | grep -cE "SUPERBASE2|superbase2|sb2-"
git show <merged-branch>:<file> | grep -cE "SUPERBASE2|superbase2|sb2-"
# Counts should not decrease.
```

For files without textual sb2 markers (route handlers, helpers): diff against the pre-merge branch and verify intentional changes only.
