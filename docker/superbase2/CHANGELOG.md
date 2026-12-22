# SuperBase² changelog

Each `## <version>` section becomes the notes of the GitHub release `sb2-v<version>`, and `./superbase2.sh update` prints the sections between your version and the new one. Releases that change databases in ways that can't be rolled back say so under **Upgrade notes**.

## 0.1.0

First versioned release. From now on, `master` only moves when a release is published, and each release pins the Studio image and every Supabase image it was tested with.

- Studio is rebuilt on upstream's TanStack Start app.
- Snippets, lints, API docs, GraphiQL and Realtime keys are served per project.
- Script installs update with `./superbase2.sh update`, which backs up every database first. Coolify installs update by redeploying.
- The `/sb2` dashboard shows when a newer release is available.
- Every Supabase image matches upstream's self-hosted 0.8.7, including its security fixes for Auth, Realtime, Storage, Postgres Meta, Logflare, Supavisor and Kong. The gateway is still Kong.
- The Edge Functions router is upstream's current one, with structured errors and logs. A `main/index.ts` you edited is kept.

**Upgrade notes:**

- **Back up first.** Storage, Realtime, Auth and Logflare migrate the main database and every project's database, and the older images can't run on them afterwards.
- **Edge Functions called from a browser must set their own [CORS headers](https://supabase.com/docs/guides/functions/cors).** The gateway no longer adds them or answers preflight requests.
- Edge Functions that use transformers.js or the `caches` global stop working with the new Edge Runtime.
- Each functions container is limited to 2 GiB of memory. Set `FUNCTIONS_MEMORY_LIMIT` to change it.
- HTML and SVG files opened directly from Storage, REST or Edge Functions URLs can't run scripts.
- Storage turns row level security back on for its own tables if you disabled it.
- `docker-compose.standalone.yml` stays on Postgres 15.

`master`'s history was rewritten for this release, so existing checkouts can't `git pull` it. Back up, then switch over by hand as described in the README's [Updating](https://github.com/zbcoding/superbase2/blob/master/docker/superbase2/README.md#updating) section. Coolify installs redeploy as usual. Later updates use `./superbase2.sh update`.
