import { createFileRoute } from '@tanstack/react-router'

import { parseJsonBody } from '@/lib/api/apiHelpers'
import type { ApiHandlerContext } from '@/lib/api/apiWrapper'
import {
  getProject,
  OPTIONAL_SERVICES,
  updateDisabledServices,
  type OptionalService,
} from '@/lib/superbase2/projects'
import { createSb2Handlers } from '@/lib/superbase2/route'

/**
 * GET  /api/superbase2/projects/{ref}/services — list service status
 * PATCH /api/superbase2/projects/{ref}/services — toggle services on/off
 *
 * Per-project services like realtime, storage, and edge functions can be
 * disabled to save resources. Auth, PostgREST, and pg-meta are always required.
 *
 * After toggling, the user must run `./superbase2.sh down <name> && ./superbase2.sh up <name>`
 * to apply changes (the compose file is regenerated from the manifest on `up`).
 */

const SERVICE_DESCRIPTIONS: Record<OptionalService, string> = {
  realtime:
    'WebSocket subscriptions and Postgres Changes. Disable if you only use REST/RPC — saves significant memory per project.',
  storage:
    'S3-compatible file storage with image transformations. Disable if you use external storage (S3, R2, Cloudflare).',
  functions:
    'Deno-based serverless edge functions. Disable if you deploy functions elsewhere (Vercel, Cloudflare Workers, AWS Lambda).',
}

function projectNotFound() {
  return Response.json({ error: { message: 'Project not found' } }, { status: 404 })
}

function handleGet({ params }: ApiHandlerContext) {
  const project = getProject(params.ref)
  if (!project) return projectNotFound()

  const disabled = new Set(project.disabled_services || [])
  return Response.json({
    services: OPTIONAL_SERVICES.map((svc) => ({
      name: svc,
      enabled: !disabled.has(svc),
      description: SERVICE_DESCRIPTIONS[svc],
    })),
    required: ['auth', 'rest', 'meta'],
  })
}

async function handlePatch({ request, params }: ApiHandlerContext) {
  if (!getProject(params.ref)) return projectNotFound()

  const { disabled_services } = await parseJsonBody<{ disabled_services?: unknown }>(request)
  if (!Array.isArray(disabled_services)) {
    return Response.json(
      { error: { message: 'disabled_services must be an array' } },
      { status: 400 }
    )
  }

  // Validate all entries are valid optional services
  const valid = new Set<string>(OPTIONAL_SERVICES)
  const invalid = disabled_services.filter((s) => !valid.has(s))
  if (invalid.length > 0) {
    return Response.json(
      {
        error: {
          message: `Invalid services: ${invalid.join(', ')}. Allowed: ${OPTIONAL_SERVICES.join(', ')}`,
        },
      },
      { status: 400 }
    )
  }

  const updated = await updateDisabledServices(params.ref, disabled_services as OptionalService[])
  if (!updated) return projectNotFound()

  return Response.json({
    message:
      'Service configuration updated. Restart containers to apply: ./superbase2.sh down <name> && ./superbase2.sh up <name>',
    disabled_services,
  })
}

export const Route = createFileRoute('/api/superbase2/projects/$ref/services')({
  server: {
    handlers: createSb2Handlers({ GET: handleGet, PATCH: handlePatch }, { guard: 'project' }),
  },
})
