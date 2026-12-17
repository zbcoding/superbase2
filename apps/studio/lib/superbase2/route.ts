import { guardSb2, guardSb2Project, requireAuth, type GuardResult } from './auth'
import { createApiHandlers, type ApiHandler, type ApiHandlerContext } from '@/lib/api/apiWrapper'

type ApiMethod = 'GET' | 'HEAD' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

/**
 * Which sb2 guard runs before the handler:
 * - `auth`: basic-auth only (per-project auth/storage admin routes)
 * - `sb2`: basic-auth + CSRF
 * - `project`: basic-auth + CSRF + SB2 enabled + `$ref` names a known project
 */
export type Sb2Guard = 'auth' | 'sb2' | 'project'

function runGuard(guard: Sb2Guard, { request, params }: ApiHandlerContext): GuardResult {
  switch (guard) {
    case 'auth':
      return requireAuth(request)
    case 'sb2':
      return guardSb2(request)
    case 'project':
      return guardSb2Project(request, params.ref)
  }
}

/**
 * `createApiHandlers` with an sb2 guard in front of every handler. A rejected
 * guard short-circuits with its response; a CSRF cookie seeded on a safe
 * request is attached to the handler's response.
 */
export function createSb2Handlers<M extends ApiMethod>(
  handlers: Record<M, ApiHandler>,
  options: { guard: Sb2Guard; withAuth?: boolean }
) {
  const guarded = {} as Record<M, ApiHandler>
  for (const method of Object.keys(handlers) as M[]) {
    const handler = handlers[method]
    guarded[method] = async (ctx) => {
      const result = runGuard(options.guard, ctx)
      if (result.reject) return result.reject

      const response = await handler(ctx)
      if (!result.setCookie) return response

      // Responses from fetch() have immutable headers; copy before appending.
      const withCookie = new Response(response.body, response)
      withCookie.headers.append('Set-Cookie', result.setCookie)
      return withCookie
    }
  }
  return createApiHandlers(guarded, { withAuth: options.withAuth })
}
