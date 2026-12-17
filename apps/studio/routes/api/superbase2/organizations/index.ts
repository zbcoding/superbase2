import { createFileRoute } from '@tanstack/react-router'

import { isSuperBase2Enabled } from '@/lib/superbase2/projects'
import { toOrganizationsResponse } from '@/lib/superbase2/response-helpers'
import { createSb2Handlers } from '@/lib/superbase2/route'

export const Route = createFileRoute('/api/superbase2/organizations/')({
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
          return Response.json(toOrganizationsResponse())
        },
      },
      { guard: 'auth' }
    ),
  },
})
