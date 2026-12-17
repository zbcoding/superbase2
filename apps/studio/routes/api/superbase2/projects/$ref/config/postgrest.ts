import { createFileRoute } from '@tanstack/react-router'

import { getProject } from '@/lib/superbase2/projects'
import { toPostgrestConfigResponse } from '@/lib/superbase2/response-helpers'
import { createSb2Handlers } from '@/lib/superbase2/route'

export const Route = createFileRoute('/api/superbase2/projects/$ref/config/postgrest')({
  server: {
    handlers: createSb2Handlers(
      {
        GET: ({ params }) => {
          const project = getProject(params.ref)
          if (!project) {
            return Response.json({ error: { message: 'Project not found' } }, { status: 404 })
          }
          return Response.json(toPostgrestConfigResponse(project))
        },
      },
      { guard: 'project' }
    ),
  },
})
