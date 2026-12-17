import nodePath from 'node:path'

import { requireAuth } from './auth'
import { getProject, isValidProjectRef } from './projects'
import { runWithSb2SnippetsDir } from './snippets-context'
import { SNIPPETS_DIR } from '@/lib/api/snippets.constants'

/**
 * SuperBase² request rewrites: platform API calls are routed to the SB2
 * handlers under `/api/superbase2/*`. Applied in `server.ts` before routing,
 * so they take precedence over the upstream `routes/api/platform/**` handlers
 * (the equivalent of Next's `beforeFiles` rewrites). First match wins.
 */
const SB2_REWRITES: Array<[RegExp, string]> = [
  // Project detail, sub-routes (settings, databases, config, etc.), list + create
  [/^\/api\/platform\/projects(\/.*)?$/, '/api/superbase2/projects$1'],
  // Org projects list (sidebar switcher)
  [
    /^\/api\/platform\/organizations\/([^/]+)\/projects$/,
    '/api/superbase2/organizations/$1/projects',
  ],
  // Org sub-routes (billing, members, etc.)
  [/^\/api\/platform\/organizations\/[^/]+\/(.+)$/, '/api/superbase2/projects/_org-catchall/$1'],
  // Organizations list and single org detail
  [/^\/api\/platform\/organizations(\/[^/]+)?$/, '/api/superbase2/organizations'],
  // Profile (embeds projects)
  [/^\/api\/platform\/profile$/, '/api/superbase2/profile'],
  // Notifications (not implemented; the catch-all returns empty defaults)
  [
    /^\/api\/platform\/notifications(\/.*)?$/,
    '/api/superbase2/projects/_org-catchall/notifications$1',
  ],
  // Config routes (gotrue, etc.)
  [/^\/api\/platform\/config\/(.+)$/, '/api/superbase2/projects/_config-catchall/$1'],
  // Per-project auth admin and storage
  [/^\/api\/platform\/(auth|storage)\/([^/]+)\/(.+)$/, '/api/superbase2/$1/$2/$3'],
]

const SNIPPETS_PATH = /^\/api\/platform\/projects\/([^/]+)\/content(?:\/|$)/

/**
 * Routes a request through the sb2 layer: SQL snippet requests run in the
 * project's snippets folder, other platform API requests are rewritten to the
 * sb2 handlers. Everything else passes through unchanged.
 */
export function handleSb2Request(
  request: Request,
  basePath = '',
  next: (request: Request) => Promise<Response>
): Promise<Response> {
  if (process.env.SUPERBASE2_ENABLED === 'false') return next(request)

  const url = new URL(request.url)
  if (!url.pathname.startsWith(`${basePath}/api/platform/`)) return next(request)

  const path = url.pathname.slice(basePath.length)

  const snippetsRef = path.match(SNIPPETS_PATH)?.[1]
  if (snippetsRef !== undefined) return serveProjectSnippets(request, snippetsRef, next)

  for (const [pattern, destination] of SB2_REWRITES) {
    if (!pattern.test(path)) continue
    url.pathname = basePath + path.replace(pattern, destination)
    return next(new Request(url, request))
  }
  return next(request)
}

/**
 * SQL snippets are served by the stock content routes (so upstream snippet
 * fixes keep applying), with the snippets folder switched to
 * `<SNIPPETS_MANAGEMENT_FOLDER>/<ref>` for the duration of the request.
 */
async function serveProjectSnippets(
  request: Request,
  ref: string,
  next: (request: Request) => Promise<Response>
): Promise<Response> {
  const auth = requireAuth(request)
  if (auth.reject) return auth.reject

  // The format check also keeps `ref` from escaping the snippets folder.
  if (!isValidProjectRef(ref) || !getProject(ref)) {
    return Response.json({ error: { message: 'Project not found' } }, { status: 404 })
  }

  // Unset folder: let the stock handler report the missing env var.
  if (SNIPPETS_DIR === '') return next(request)

  return runWithSb2SnippetsDir(nodePath.join(SNIPPETS_DIR, ref), () => next(request))
}
