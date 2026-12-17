import { createFileRoute } from '@tanstack/react-router'

import { getProjectApiUrl, relayJsonResponse } from '@/lib/superbase2/project-api'
import { getProject } from '@/lib/superbase2/projects'
import { createSb2Handlers } from '@/lib/superbase2/route'

// PostgREST OpenAPI spec of this project (the API docs pages read it).
export const Route = createFileRoute('/api/superbase2/projects/$ref/api/rest')({
  server: {
    handlers: createSb2Handlers(
      {
        GET: async ({ params }) => {
          // The project guard has already checked that the project exists.
          const project = getProject(params.ref)!
          const response = await fetch(`${getProjectApiUrl(project)}/rest/v1/`, {
            headers: { apikey: project.service_role_key },
          })
          return relayJsonResponse(response)
        },
        HEAD: () => new Response(null),
      },
      { guard: 'project' }
    ),
  },
})
