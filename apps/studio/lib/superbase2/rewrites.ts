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

/** Returns the rewritten request, or the original when no rule applies. */
export function rewriteSb2Request(request: Request, basePath = ''): Request {
  if (process.env.SUPERBASE2_ENABLED === 'false') return request

  const url = new URL(request.url)
  if (!url.pathname.startsWith(`${basePath}/api/platform/`)) return request

  const path = url.pathname.slice(basePath.length)
  for (const [pattern, destination] of SB2_REWRITES) {
    if (!pattern.test(path)) continue
    url.pathname = basePath + path.replace(pattern, destination)
    return new Request(url, request)
  }
  return request
}
