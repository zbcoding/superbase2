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
  [/^\/api\/platform\/projects(\/.*)?$/i, '/api/superbase2/projects$1'],
  // Org projects list (sidebar switcher)
  [
    /^\/api\/platform\/organizations\/([^/]+)\/projects$/i,
    '/api/superbase2/organizations/$1/projects',
  ],
  // Org sub-routes (billing, members, etc.)
  [/^\/api\/platform\/organizations\/[^/]+\/(.+)$/i, '/api/superbase2/projects/_org-catchall/$1'],
  // Organizations list and single org detail
  [/^\/api\/platform\/organizations(\/[^/]+)?$/i, '/api/superbase2/organizations'],
  // Profile (embeds projects)
  [/^\/api\/platform\/profile$/i, '/api/superbase2/profile'],
  // Notifications (not implemented; the catch-all returns empty defaults)
  [
    /^\/api\/platform\/notifications(\/.*)?$/i,
    '/api/superbase2/projects/_org-catchall/notifications$1',
  ],
  // Config routes (gotrue, etc.)
  [/^\/api\/platform\/config\/(.+)$/i, '/api/superbase2/projects/_config-catchall/$1'],
  // Per-project auth admin and storage
  [/^\/api\/platform\/(auth|storage)\/([^/]+)\/(.+)$/i, '/api/superbase2/$1/$2/$3'],
]

const PLATFORM_API = /^\/api\/platform\//i

const ROUTER_PERCENT_RE = /%25|%5C/gi

/** Mirrors @tanstack/router-core `decodePath`: `decodeURI` per chunk, `%25`/`%5C` left raw. */
function decodeRouterPath(path: string): string {
  if (!/[%\\\x00-\x1f\x7f]/.test(path)) return path
  const decode = (chunk: string) => {
    try {
      return decodeURI(chunk)
    } catch {
      return chunk.replace(/%[0-9A-F]{2}/gi, (match) => {
        try {
          return decodeURI(match)
        } catch {
          return match
        }
      })
    }
  }
  let result = ''
  let cursor = 0
  for (const match of path.matchAll(ROUTER_PERCENT_RE)) {
    result += decode(path.slice(cursor, match.index)) + match[0]
    cursor = match.index + match[0].length
  }
  return result + decode(path.slice(cursor))
}

const SNIPPETS_PATH = /^\/api\/platform\/projects\/([^/]+)\/content(?:\/|$)/i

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
  const pathname = url.pathname
  if (!pathname.toLowerCase().startsWith(basePath.toLowerCase())) return next(request)
  const rawPath = pathname.slice(basePath.length)

  // The router matches routes case-insensitively, on the path decoded the way
  // @tanstack/router-core's decodePath does. Match the same way here, or a
  // variant like `/api/Platform/...` or `/api/%70latform/...` would skip the
  // sb2 layer and reach the unguarded upstream handlers, which act on the
  // main stack.
  const routerPath = decodeRouterPath(rawPath).replace(/\/{2,}/g, '/')
  if (!PLATFORM_API.test(routerPath)) return next(request)

  // Rewrite the raw path so encoded parameters (bucket ids, etc.) stay
  // encoded. If only the decoded form matches, the request hides a platform
  // path behind encoding Studio itself never produces: refuse it.
  const unmatchedEncoding = () =>
    Promise.resolve(Response.json({ error: { message: 'Malformed path' } }, { status: 400 }))

  if (SNIPPETS_PATH.test(routerPath)) {
    const snippetsRef = rawPath.match(SNIPPETS_PATH)?.[1]
    if (snippetsRef === undefined) return unmatchedEncoding()
    return serveProjectSnippets(request, snippetsRef, next)
  }

  for (const [pattern, destination] of SB2_REWRITES) {
    if (!pattern.test(routerPath)) continue
    if (!pattern.test(rawPath)) return unmatchedEncoding()
    url.pathname = basePath + rawPath.replace(pattern, destination)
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
