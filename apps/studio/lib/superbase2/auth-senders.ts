import { getAuthEndpoint } from './auth-client'
import { createSb2Handlers, type Sb2Guard } from './route'
import { fetchPost } from '@/data/fetchers'
import { constructHeaders, parseJsonBody } from '@/lib/api/apiHelpers'

/**
 * SB2 variant of upstream's `createAuthSenderHandlers`: same request/response
 * shape, but behind an sb2 guard and sent to the per-project GoTrue resolved
 * from `$ref` (falls back to the main stack when the ref is not an SB2 project).
 */
export function createSb2AuthSenderHandlers(
  endpoint: 'invite' | 'magiclink' | 'otp' | 'recover',
  field: 'email' | 'phone',
  guard: Sb2Guard
) {
  return createSb2Handlers(
    {
      POST: async ({ request, params }) => {
        const body = await parseJsonBody<Partial<Record<typeof field, string>>>(request)
        const auth = getAuthEndpoint(params.ref)
        const headers = constructHeaders({
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${auth.serviceKey}`,
        })

        const response = await fetchPost(
          `${auth.url}/${endpoint}`,
          { [field]: body[field] },
          { headers }
        )
        if (response.error) {
          const { code, message } = response.error
          return Response.json({ message }, { status: code ?? 500 })
        }
        return Response.json(response)
      },
    },
    { guard }
  )
}
