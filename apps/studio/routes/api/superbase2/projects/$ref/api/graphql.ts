import { createFileRoute } from '@tanstack/react-router'

import { parseJsonBody } from '@/lib/api/apiHelpers'
import { getProjectApiUrl, relayJsonResponse } from '@/lib/superbase2/project-api'
import { getProject } from '@/lib/superbase2/projects'
import { createSb2Handlers } from '@/lib/superbase2/route'

// GraphiQL requests against this project's pg_graphql endpoint.
export const Route = createFileRoute('/api/superbase2/projects/$ref/api/graphql')({
  server: {
    handlers: createSb2Handlers(
      {
        POST: async ({ request, params }) => {
          // The project guard has already checked that the project exists.
          const project = getProject(params.ref)!
          const authorizationHeader = request.headers.get('x-graphql-authorization')
          const body = await parseJsonBody(request)

          const response = await fetch(`${getProjectApiUrl(project)}/graphql/v1`, {
            method: 'POST',
            headers: {
              apikey: project.service_role_key,
              Authorization: authorizationHeader ?? `Bearer ${project.anon_key}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
          })
          return relayJsonResponse(response)
        },
      },
      { guard: 'project' }
    ),
  },
})
