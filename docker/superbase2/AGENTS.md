AGENTS.md for Superbase2 development

# Project Documentation

## Documentation Location

All project documentation files related to sb2 should be created in the `../superbase2/docker/superbase2/docs.local` directory.

# General

## Documenting tools
Maintain docs.local/papercuts.md, a global log shared by all sessions of anything that slowed down development. When you lose time to one mid-session, append date · symptom · fix · project. Check this file first when tooling fails mysteriously.


# SuperBase² specifics

## Layout
- sb2 code lives in new files: `docker/superbase2/` (CLI `superbase2.sh`, Node agent `agent/agent.js`, per-project template `templates/docker-compose.project.yml.tpl`), `apps/studio/lib/superbase2/`, `apps/studio/routes/api/superbase2/`, `apps/studio/routes/sb2.tsx`, `apps/studio/components/interfaces/SuperBase2/`.
- Upstream Supabase files that sb2 edits in place are listed in `SB2_MODIFIED_FILES.md` (repo root). Update that list whenever you edit an upstream file.
- Deploy layouts: `docker/docker-compose.coolify.yml` (Coolify, flattened), `docker/docker-compose.superbase2.yml` (overlay on upstream `docker/docker-compose.yml`), `docker/superbase2/docker-compose.standalone.yml`. A compose change usually belongs in all three.
- The agent image is `node:22-alpine` with BusyBox tools (no `flock -w`, no `bun`). `superbase2.sh` must run there and on a plain host.

## Git and deploy
- Branch `development`, on top of `upstream/master` (supabase/supabase). Don't push unless the user asks.
- Until the first final release (`0.1.0`), bring in upstream by rebasing, then force `release-test` to the next candidate once, since CI can only fast-forward it. After `0.1.0`, merge upstream and never rebase: other people's checkouts follow `master`, and `./superbase2.sh update` and CI only fast-forward it.
- Upgrading Supabase images: take the pins and the settings they need from upstream's `docker-compose*.yml`, `docker/CHANGELOG.md` and `docker/volumes/`. Update `docker-compose.coolify.yml`, `docker-compose.standalone.yml` (Postgres stays 15 there), the project template, `kong-base.yml.tpl`, the per-project routes in `superbase2.sh`, and the copies in `agent/configs/` (`kong/temp.yml` is upstream's `kong.yml` verbatim).
- Then upgrade a stack with projects in place from the old version, and test Postgres Changes in a project. Each project's Realtime runs as a non-superuser role, so a new tenant migration that needs superuser stops there while the main stack works (see the skipped versions in `_ensure_realtime_db`).
- Server facts (app UUID, secrets present, projects, limits) are in `docs.local/coolify-server.md`; read that before logging in to the server.

## Branches and releases
Three branches, each moving only for its own reason:

| Branch | Moves when | Who runs it | Studio image |
|---|---|---|---|
| `development` | every commit | the maintainer's Coolify test app, most of the time; CI calls `COOLIFY_WEBHOOK` to redeploy it after Studio builds | `:development` (compose default) |
| `release-test` | CI, after each `sb2-v*` tag (candidate or final) has its image | the same test app, switched to this branch to test a candidate for days or weeks | the tagged commit's pin (`:<version>-rc.N`) |
| `master` | CI, after a final `sb2-v<version>` tag has its image | everyone else: Coolify apps and `install.sh` checkouts | the tagged commit's pin (`:<version>`) |

No branch needs `STUDIO_IMAGE_TAG`. `release.sh` pins the version in the commit it tags, then commits `development` straight back to `:development`, so the tags, `release-test` and `master` carry the pin and `development` never does.

Switching the test app between branches: only switch to `release-test` right after cutting a candidate from the `development` you're running. If `development` has moved ahead since (newer Supabase images), the switch runs older images on a database their newer versions already migrated one way.

- Cut releases only with `docker/superbase2/release.sh <version>[-rc.N]` on `development`. It pins Studio in all three compose files, commits, tags and pushes; `.github/workflows/build-studio-image.yml` does the rest. CI moves `release-test` and `master` by fast-forward only (`force=false`), so never commit to them directly.
- Each release needs a `## <version>` section in `docker/superbase2/CHANGELOG.md` (a candidate uses its final version's section). It becomes the GitHub release notes and what `./superbase2.sh update` prints. Say under **Upgrade notes** when a release migrates databases one way.
- Studio, sb2-agent and the compose files must come from the same commit: the agent is built from the deployed checkout, Studio from the pin. Never test a release by overriding `STUDIO_IMAGE_TAG` on a `development` deployment; switch the app to `release-test` instead.
- Studio reads its release version from `SB2_VERSION`, baked in by CI only for `sb2-v*` tags. With it, the `/sb2` banner compares against GitHub's latest final release (candidates count as older than their final). Without it (`:development`), the banner lists newer upstream Supabase image pins: the to-do list for the next release.
- Updates are deliberate and backed up: `./superbase2.sh update` dumps every database before pulling; Coolify users run the banner's backup command, then Redeploy. Storage, Realtime, Auth and Logflare migrations are one-way, and project stacks follow the main stack's images.

## Verification
- Verify per-project behaviour on a local Coolify-layout stack (`docker compose -p <name> -f docker/docker-compose.coolify.yml`), not only with `bash -n` / `node --check`. Tear it down afterwards (containers, `<name>_*` volumes, `supabase-<project>_*` volumes and networks).
- Studio: `pnpm exec tsc --noEmit` in `apps/studio`.
