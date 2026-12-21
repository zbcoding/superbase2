import { createFileRoute } from '@tanstack/react-router'

import { AgentUnavailableError, getMainStackImages } from '@/lib/superbase2/agent-client'
import { isSuperBase2Enabled } from '@/lib/superbase2/projects'
import { createSb2Handlers } from '@/lib/superbase2/route'

/**
 * SuperBase² update check endpoint.
 *
 * GET  /api/superbase2/upgrade
 *
 * A release build (CI bakes SB2_VERSION into the Studio image) compares its
 * version with the latest SuperBase² release on GitHub. Each release pins the
 * Studio and Supabase images it was tested with, so installs only ever move
 * between tested releases.
 *
 * A development build has no version. It compares the images the main stack
 * runs (read from Docker by the sb2-agent) with the versions upstream pins in
 * its self-hosting compose files, so the maintainer knows what the next
 * release should bump.
 */

interface ImageStatus {
  service: string
  current: string | null
  latest: string | null
  updateAvailable: boolean
}

interface LatestRelease {
  version: string
  url: string
}

const LATEST_RELEASE_URL = 'https://api.github.com/repos/zbcoding/superbase2/releases/latest'
// Unauthenticated GitHub API calls are limited to 60 an hour per IP, and the
// dashboard checks on every load.
const RELEASE_CACHE_MS = 60 * 60 * 1000

const UPSTREAM_COMPOSE_BASE = 'https://raw.githubusercontent.com/supabase/supabase/master/docker'

// Storage, Realtime, Auth and Logflare migrate their schemas on start, and
// project stacks follow the main stack's images, so an update migrates every
// project database with no way back.
const IRREVERSIBLE_NOTE =
  "Some updates change every project's database in ways that can't be rolled back."

// Every upstream compose file that pins an image the SuperBase² stacks run.
// pg15/pg17 both pin supabase/postgres; the one matching the running major wins.
const UPSTREAM_COMPOSE_FILES = [
  'docker-compose.yml',
  'docker-compose.kong.yml',
  'docker-compose.logs.yml',
  'docker-compose.pg15.yml',
  'docker-compose.pg17.yml',
]

let releaseCache: { at: number; release: LatestRelease } | null = null

async function fetchLatestRelease(): Promise<LatestRelease> {
  if (releaseCache && Date.now() - releaseCache.at < RELEASE_CACHE_MS) return releaseCache.release
  const res = await fetch(LATEST_RELEASE_URL, {
    headers: { Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(5000),
  })
  if (!res.ok) throw new Error(`Fetching the latest SuperBase² release failed: HTTP ${res.status}`)
  const body: { tag_name?: unknown; html_url?: unknown } = await res.json()
  if (
    typeof body.tag_name !== 'string' ||
    !body.tag_name.startsWith('sb2-v') ||
    typeof body.html_url !== 'string'
  ) {
    throw new Error('The latest SuperBase² release has no sb2-v<version> tag')
  }
  const release = { version: body.tag_name.slice('sb2-v'.length), url: body.html_url }
  releaseCache = { at: Date.now(), release }
  return release
}

function splitImage(image: string): { repo: string; tag: string | null } {
  const withoutDigest = image.split('@')[0]
  const colon = withoutDigest.lastIndexOf(':')
  // A colon before the last slash is a registry port, not a tag.
  if (colon === -1 || colon < withoutDigest.lastIndexOf('/')) {
    return { repo: withoutDigest, tag: null }
  }
  return { repo: withoutDigest.slice(0, colon), tag: withoutDigest.slice(colon + 1) }
}

/** repo → every tag upstream pins for it. */
async function fetchUpstreamPins(): Promise<Map<string, string[]>> {
  const pins = new Map<string, string[]>()
  const files = await Promise.all(
    UPSTREAM_COMPOSE_FILES.map(async (file) => {
      const res = await fetch(`${UPSTREAM_COMPOSE_BASE}/${file}`, {
        signal: AbortSignal.timeout(5000),
      })
      if (!res.ok) throw new Error(`Fetching upstream ${file} failed: HTTP ${res.status}`)
      return res.text()
    })
  )
  for (const content of files) {
    for (const match of content.matchAll(/^\s*image:\s*['"]?([^\s'"#]+)/gm)) {
      const { repo, tag } = splitImage(match[1])
      if (!tag) continue
      pins.set(repo, [...(pins.get(repo) ?? []), tag])
    }
  }
  return pins
}

function versionParts(tag: string): number[] {
  return tag
    .replace(/^v/, '')
    .replace(/-.*$/, '')
    .split('.')
    .map((p) => parseInt(p, 10) || 0)
}

/** >0 if a > b, <0 if a < b, 0 if equal. */
function compareVersions(a: string, b: string): number {
  const pa = versionParts(a)
  const pb = versionParts(b)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

/**
 * Upstream's pin for the same major version as `current`, or null. A major
 * version change (Postgres 15 → 17, or a 1.x → 2.x service) needs a migration
 * and is never offered as a routine update.
 */
function upstreamPinFor(current: string, candidates: string[]): string | null {
  const major = versionParts(current)[0]
  const sameMajor = candidates.filter((tag) => versionParts(tag)[0] === major)
  if (sameMajor.length === 0) return null
  return sameMajor.sort((a, b) => compareVersions(b, a))[0]
}

function errorResponse(err: unknown, fallback: string, status: number) {
  const message = err instanceof Error ? err.message : fallback
  return Response.json({ error: { message } }, { status })
}

async function checkRelease(current: string) {
  let latest: LatestRelease
  try {
    latest = await fetchLatestRelease()
  } catch (err) {
    return errorResponse(err, 'Could not fetch the latest SuperBase² release', 502)
  }
  // compareVersions ignores suffixes, but a release candidate (0.2.0-rc.1) is
  // older than its final release (0.2.0).
  const order = compareVersions(latest.version, current)
  const updateAvailable = order > 0 || (order === 0 && /-rc\.\d+$/.test(current))

  // Coolify generates the compose file on every deploy and always injects
  // COOLIFY_RESOURCE_UUID; it deploys with that UUID as the compose project,
  // which is how the backup command finds this install's db container.
  const coolifyUuid = process.env.COOLIFY_RESOURCE_UUID
  // Layouts other than install.sh's (the standalone file) start the stack
  // with their own compose command, which update must reuse.
  const composeCmd = process.env.SUPERBASE2_COMPOSE_CMD || 'docker compose'
  const updateCmd =
    composeCmd === 'docker compose'
      ? './superbase2.sh update'
      : `SUPERBASE2_COMPOSE_CMD="${composeCmd}" ./superbase2.sh update`

  return Response.json({
    kind: 'release',
    current,
    latest: latest.version,
    releaseUrl: latest.url,
    updateAvailable,
    note: !updateAvailable
      ? null
      : coolifyUuid
        ? `${IRREVERSIBLE_NOTE} Back up the database from the server with the command below, then redeploy in Coolify. Running projects switch to the new version once the stack is up.`
        : `${IRREVERSIBLE_NOTE} Run the update from your SuperBase² checkout. It backs up every database first, then updates the stack and running projects.`,
    instructions: !updateAvailable
      ? null
      : coolifyUuid
        ? [
            `docker exec $(docker ps -q -f label=com.docker.compose.project=${coolifyUuid} -f label=com.docker.compose.service=db) pg_dumpall -U supabase_admin | gzip > sb2-backup-$(date +%F).sql.gz`,
          ]
        : ['cd docker/superbase2', updateCmd],
  })
}

async function checkImages() {
  let currentImages: Record<string, string>
  try {
    currentImages = await getMainStackImages()
  } catch (err) {
    const message =
      err instanceof AgentUnavailableError ? err.message : 'Could not read running images'
    return Response.json({ error: { message } }, { status: 503 })
  }

  let pins: Map<string, string[]>
  try {
    pins = await fetchUpstreamPins()
  } catch (err) {
    return errorResponse(err, 'Could not fetch upstream versions', 502)
  }

  const results: ImageStatus[] = []
  for (const [service, image] of Object.entries(currentImages)) {
    const { repo, tag } = splitImage(image)
    const candidates = pins.get(repo)
    // Images upstream doesn't pin (the SuperBase² Studio and agent, alpine
    // one-shots) have nothing to compare against.
    if (!tag || !candidates) continue
    const latest = upstreamPinFor(tag, candidates)
    results.push({
      service,
      current: tag,
      latest,
      updateAvailable: latest !== null && compareVersions(latest, tag) > 0,
    })
  }

  return Response.json({
    kind: 'images',
    hasUpdates: results.some((r) => r.updateAvailable),
    services: results.sort((a, b) => a.service.localeCompare(b.service)),
  })
}

async function handleGet() {
  if (!isSuperBase2Enabled()) {
    return Response.json({ error: { message: 'SuperBase² is not enabled' } }, { status: 404 })
  }
  const version = process.env.SB2_VERSION
  return version ? checkRelease(version) : checkImages()
}

export const Route = createFileRoute('/api/superbase2/upgrade')({
  server: {
    handlers: createSb2Handlers({ GET: handleGet }, { guard: 'auth' }),
  },
})
