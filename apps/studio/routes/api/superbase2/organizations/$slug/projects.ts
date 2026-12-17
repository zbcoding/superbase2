import { createFileRoute } from '@tanstack/react-router'

import { isSuperBase2Enabled, listProjects } from '@/lib/superbase2/projects'
import { clampPagination, toOrgProjectsResponse } from '@/lib/superbase2/response-helpers'
import { createSb2Handlers } from '@/lib/superbase2/route'

export const Route = createFileRoute('/api/superbase2/organizations/$slug/projects')({
  server: {
    handlers: createSb2Handlers(
      {
        GET: ({ request }) => {
          if (!isSuperBase2Enabled()) {
            return Response.json(
              { error: { message: 'SuperBase² is not enabled' } },
              { status: 404 }
            )
          }

          const { searchParams } = new URL(request.url)
          const { limit, offset } = clampPagination(searchParams, { limit: 96, offset: 0 })
          const sort = searchParams.get('sort') || 'name_asc'
          const search = searchParams.get('search') ?? undefined

          return Response.json(
            toOrgProjectsResponse(listProjects(), { limit, offset, sort, search })
          )
        },
      },
      { guard: 'auth' }
    ),
  },
})
