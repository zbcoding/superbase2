import { createFileRoute } from '@tanstack/react-router'

import { isSuperBase2Enabled, listProjects } from '@/lib/superbase2/projects'
import { toProfileResponse } from '@/lib/superbase2/response-helpers'
import { createSb2Handlers } from '@/lib/superbase2/route'

export const Route = createFileRoute('/api/superbase2/profile/')({
  server: {
    handlers: createSb2Handlers(
      {
        GET: () => {
          if (!isSuperBase2Enabled()) {
            return Response.json(
              { error: { message: 'SuperBase² is not enabled' } },
              { status: 404 }
            )
          }
          return Response.json(toProfileResponse(listProjects()))
        },
      },
      { guard: 'auth' }
    ),
  },
})
