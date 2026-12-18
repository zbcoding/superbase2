import { createFileRoute } from '@tanstack/react-router'

import { constructHeaders, parseJsonBody } from '@/lib/api/apiHelpers'
import { pgMetaErrorResponse } from '@/lib/api/self-hosted/pg-meta'
import { executeQuery } from '@/lib/api/self-hosted/query'
import { createSb2Handlers } from '@/lib/superbase2/route'

export const Route = createFileRoute('/api/platform/pg-meta/$ref/query/')({
  server: {
    handlers: createSb2Handlers(
      {
        POST: async ({ request, params }) => {
          const { query } = await parseJsonBody<{ query: string }>(request)
          const headers = constructHeaders(Object.fromEntries(request.headers))
          const { data, error } = await executeQuery({ query, headers, ref: params.ref })

          return error ? pgMetaErrorResponse(error) : Response.json(data)
        },
      },
      { guard: 'upstreamProject', withAuth: true }
    ),
  },
})
