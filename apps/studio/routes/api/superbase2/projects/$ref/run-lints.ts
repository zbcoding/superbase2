import { createFileRoute } from '@tanstack/react-router'

import { constructHeaders } from '@/lib/api/apiHelpers'
import { DEFAULT_EXPOSED_SCHEMAS } from '@/lib/api/self-hosted/constants'
import { getLints } from '@/lib/api/self-hosted/lints'
import { createSb2Handlers } from '@/lib/superbase2/route'

// Same as the stock self-hosted handler, but runs the lints in this project's database.
export const Route = createFileRoute('/api/superbase2/projects/$ref/run-lints')({
  server: {
    handlers: createSb2Handlers(
      {
        GET: async ({ request, params }) => {
          const { data, error } = await getLints({
            headers: constructHeaders(Object.fromEntries(request.headers)),
            exposedSchemas: DEFAULT_EXPOSED_SCHEMAS,
            ref: params.ref,
          })

          if (error) {
            return Response.json(error, { status: 400 })
          }
          return Response.json(data)
        },
      },
      { guard: 'project' }
    ),
  },
})
