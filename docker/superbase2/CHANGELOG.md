# SuperBase² changelog

Each `## <version>` section becomes the notes of the GitHub release `sb2-v<version>`, and `./superbase2.sh update` prints the sections between your version and the new one. Releases that change databases in ways that can't be rolled back say so under **Upgrade notes**.

## 0.1.0

First versioned release. From now on, `master` only moves when a release is published, and each release pins the Studio image and every Supabase image it was tested with.

- Studio is rebuilt on upstream's TanStack Start app.
- Snippets, lints, API docs, GraphiQL and Realtime keys are served per project.
- Script installs update with `./superbase2.sh update`, which backs up every database first. Coolify installs update by redeploying.
- The `/sb2` dashboard shows when a newer release is available.

**Upgrade notes:** `master`'s history was rewritten for this release, so existing checkouts can't `git pull` it. Back up, then switch over by hand as described in the README's [Updating](https://github.com/zbcoding/superbase2/blob/master/docker/superbase2/README.md#updating) section. Coolify installs redeploy as usual. Later updates use `./superbase2.sh update`.
