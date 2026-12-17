import { createFileRoute } from '@tanstack/react-router'

import { getProject } from '@/lib/superbase2/projects'
import { createSb2Handlers } from '@/lib/superbase2/route'

// The stock self-hosted handler returns the main stack's service key; the
// Realtime Inspector needs this project's key to connect to its Realtime.
export const Route = createFileRoute('/api/superbase2/projects/$ref/api-keys/temporary')({
  server: {
    handlers: createSb2Handlers(
      {
        POST: ({ params }) =>
          // The project guard has already checked that the project exists.
          Response.json({ api_key: getProject(params.ref)!.service_role_key }),
      },
      { guard: 'project' }
    ),
  },
})
