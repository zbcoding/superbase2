import { createFileRoute } from '@tanstack/react-router'

import { getProject, isSuperBase2Enabled, isValidProjectRef } from '@/lib/superbase2/projects'
import { toPostgrestConfigResponse } from '@/lib/superbase2/response-helpers'
import { createSb2Handlers } from '@/lib/superbase2/route'

function sb2DisabledResponse() {
  return Response.json({ error: { message: 'SuperBase² is not enabled' } }, { status: 404 })
}

/**
 * GET /api/superbase2/projects/{ref}/config
 *
 * Returns a minimal config object. The existing self-hosted handler at
 * /api/platform/projects/$ref/config returns hardcoded values; we do the
 * same but with per-project JWT secret.
 */
export const Route = createFileRoute('/api/superbase2/projects/$ref/config/')({
  server: {
    handlers: createSb2Handlers(
      {
        GET: ({ params }) => {
          if (!isSuperBase2Enabled()) return sb2DisabledResponse()

          const project = isValidProjectRef(params.ref) ? getProject(params.ref) : undefined
          if (!project) {
            return Response.json({ error: { message: 'Project not found' } }, { status: 404 })
          }

          return Response.json(toPostgrestConfigResponse(project))
        },
        // Config changes are not persisted; accept them so Studio doesn't error.
        PATCH: () => {
          if (!isSuperBase2Enabled()) return sb2DisabledResponse()
          return Response.json({})
        },
      },
      { guard: 'sb2' }
    ),
  },
})
