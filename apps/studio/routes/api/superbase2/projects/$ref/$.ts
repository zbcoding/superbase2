import crypto from 'crypto'
import path from 'path'
import { createFileRoute } from '@tanstack/react-router'

import { parseJsonBody } from '@/lib/api/apiHelpers'
import type { ApiHandlerContext } from '@/lib/api/apiWrapper'
import {
  getProject,
  isSuperBase2Enabled,
  isValidProjectRef,
  type MultiProject,
} from '@/lib/superbase2/projects'
import { createSb2Handlers } from '@/lib/superbase2/route'

/**
 * Catch-all handler for project sub-routes not explicitly handled by
 * SuperBase². For pg-meta routes, proxies to the per-project pg-meta
 * container. For other routes, returns sensible empty/default responses
 * so Studio pages don't crash.
 *
 * Specific sub-routes (databases, settings, config/*) have their own
 * dedicated handlers that take priority over this catch-all.
 *
 * Uses the 'sb2' guard, not 'project': the `_org-catchall` and
 * `_config-catchall` refs produced by the request rewrites aren't projects.
 */
async function handler({ request, params }: ApiHandlerContext) {
  if (!isSuperBase2Enabled()) {
    return Response.json({ error: { message: 'SuperBase² is not enabled' } }, { status: 404 })
  }

  const ref = params.ref
  const subPath = params._splat ?? ''

  // Catch-all routes rewritten for org sub-routes and config that don't need
  // project context — return sensible defaults.
  if (ref === '_org-catchall' || ref === '_config-catchall') {
    return handleGenericCatchall(request, subPath)
  }

  const project = isValidProjectRef(ref) ? getProject(ref) : undefined
  if (!project) {
    return Response.json({ error: { message: 'Project not found' } }, { status: 404 })
  }

  // Proxy pg-meta requests to the per-project pg-meta container
  if (subPath === 'pg' || subPath.startsWith('pg/')) {
    return proxyPgMeta(request, project, subPath)
  }

  // SQL snippet item lookup. Snippets aren't persisted server-side in
  // multi-project self-hosted mode, so any specific id can't be found.
  // Return 404 with the message Studio expects so /sql/[id] renders the
  // "Unable to find snippet" admonition instead of an infinite spinner.
  if (subPath.startsWith('content/item/')) {
    if (request.method === 'GET' || request.method === 'DELETE') {
      return Response.json({ code: 404, message: 'Content not found.' }, { status: 404 })
    }
    return Response.json({ data: null })
  }

  // Return sensible defaults for known sub-routes that Studio may call
  switch (subPath) {
    case 'api/rest':
    case 'api/graphql':
      // API endpoint info — return empty schema info
      return Response.json({})

    case 'billing/addons':
      return Response.json({ selected_addons: [], available_addons: [] })

    case 'content':
      // SQL snippets / saved queries. Studio's content query spreads
      // `data.data` expecting an array of snippets + optional cursor.
      if (request.method === 'GET') {
        return Response.json({ data: [], cursor: undefined })
      }
      if (request.method === 'POST') {
        // Return the submitted content back so Studio thinks it was saved.
        // In multi-project self-hosted mode, snippets aren't persisted server-side.
        const body = await parseJsonBody<Record<string, unknown>>(request)
        return Response.json({ data: { id: crypto.randomUUID(), ...body } }, { status: 201 })
      }
      return Response.json({ data: null })

    case 'content/count':
      return Response.json({ data: 0 })

    case 'content/folders':
      // Studio's useSQLSnippetFoldersQuery spreads `data.data` into each
      // page and expects `{ folders: [], contents: [] }`. Returning an
      // array here leaves `page.contents` undefined and crashes the SQL
      // editor inside `allSnippetsInView` flatMap/filter.
      return Response.json({ data: { folders: [], contents: [] }, cursor: undefined })

    case 'run-lints':
      return Response.json([])

    case 'infra-monitoring':
      return Response.json({ data: [] })

    case 'api-keys/temporary':
      return Response.json({ data: null })

    default:
      // For any other sub-route, return an empty object for GET,
      // 200 for mutations — prevents Studio from showing error toasts
      if (request.method === 'GET') {
        return Response.json({})
      }
      return Response.json({ data: null })
  }
}

/**
 * Handle generic catch-all routes for org sub-routes (billing, members, etc.)
 * and config routes that the request rewrites send here to avoid 500s from
 * stock handlers.
 */
function handleGenericCatchall(request: Request, subPath: string) {
  // Return safe defaults for known patterns
  if (subPath.includes('billing')) {
    return Response.json({ plan: { id: 'enterprise', name: 'Enterprise' } })
  }
  if (subPath.includes('members')) {
    return Response.json([
      { id: 1, username: 'admin', primary_email: 'admin@localhost', role_name: 'Owner' },
    ])
  }
  if (request.method === 'GET') {
    return Response.json({})
  }
  return Response.json({ data: null })
}

const NULL_BODY_STATUSES = new Set([204, 205, 304])

/**
 * Proxy requests to the per-project pg-meta container.
 *
 * Per-project pg-meta containers are started by `./superbase2.sh up <name>`
 * and are accessible on the Docker network as `meta-<name>:8080`.
 */
async function proxyPgMeta(request: Request, project: MultiProject, subPath: string) {
  const metaPath = subPath.replace(/^pg\/?/, '')
  // Lowercase the hostname: URL normalizes to lowercase, so the hostname
  // equality check below would always fail for project names with uppercase letters.
  const metaHost = `meta-${project.name}`.toLowerCase()

  // Reject path traversal attempts — check both the raw path and URL-decoded
  // variants (%2e%2e, %2f%2f, etc.) that could bypass a plain string check.
  const decodedMetaPath = (() => {
    try {
      return decodeURIComponent(metaPath)
    } catch {
      return metaPath
    }
  })()
  const normalizedPath = path.posix.normalize(decodedMetaPath)
  if (
    metaPath.includes('..') ||
    metaPath.includes('//') ||
    decodedMetaPath.includes('..') ||
    normalizedPath.startsWith('..')
  ) {
    return Response.json({ error: { message: 'Invalid path' } }, { status: 400 })
  }

  // Construct URL safely using URL class to prevent protocol/host injection.
  const metaUrl = new URL(`http://${metaHost}:8080/${metaPath}`)
  if (metaUrl.hostname !== metaHost) {
    return Response.json({ error: { message: 'Invalid proxy target' } }, { status: 400 })
  }
  // Forward the query string as-is, including repeated params (?foo=a&foo=b).
  metaUrl.search = new URL(request.url).search

  try {
    // Forward relevant headers from the original request
    const proxyHeaders: Record<string, string> = {
      'Content-Type': request.headers.get('content-type') || 'application/json',
    }
    const authorization = request.headers.get('authorization')
    if (authorization) proxyHeaders['Authorization'] = authorization
    const connectionEncrypted = request.headers.get('x-connection-encrypted')
    if (connectionEncrypted) proxyHeaders['x-connection-encrypted'] = connectionEncrypted

    const proxyTimeoutMs = parseInt(process.env.SUPERBASE2_PROXY_TIMEOUT_MS || '15000', 10)
    const fetchOpts: RequestInit = {
      method: request.method,
      headers: proxyHeaders,
      signal: AbortSignal.timeout(proxyTimeoutMs),
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      const body = await request.arrayBuffer()
      if (body.byteLength > 0) fetchOpts.body = body
    }

    const proxyRes = await fetch(metaUrl, fetchOpts)
    // Buffer the body inside the try: the timeout signal also covers reading
    // it, and a timeout here must surface as 504 rather than a truncated stream.
    const body = NULL_BODY_STATUSES.has(proxyRes.status) ? null : await proxyRes.arrayBuffer()
    const contentType = proxyRes.headers.get('content-type')

    return new Response(body, {
      status: proxyRes.status,
      headers: contentType ? { 'Content-Type': contentType } : undefined,
    })
  } catch (err: unknown) {
    console.error(`pg-meta proxy error for project '${project.name}':`, err)
    // Distinguish timeout from connection refused so callers can act accordingly.
    const isTimeout = err instanceof Error && err.name === 'TimeoutError'
    if (isTimeout) {
      return Response.json(
        { error: { message: 'pg-meta request timed out. The container may be overloaded.' } },
        { status: 504 }
      )
    }
    return Response.json(
      {
        error: { message: 'pg-meta is not reachable. Ensure per-project containers are running.' },
      },
      { status: 503 }
    )
  }
}

export const Route = createFileRoute('/api/superbase2/projects/$ref/$')({
  server: {
    handlers: createSb2Handlers(
      { GET: handler, POST: handler, PUT: handler, PATCH: handler, DELETE: handler },
      { guard: 'sb2' }
    ),
  },
})
