import { createFileRoute } from '@tanstack/react-router'

import { createApiHandlers } from '@/lib/api/apiWrapper'

/**
 * SuperBase² — unauthenticated health check endpoint.
 *
 * Used by Docker/Coolify healthchecks. Must not require auth so that
 * the healthcheck passes regardless of DASHBOARD_PASSWORD configuration.
 */
export const Route = createFileRoute('/api/superbase2/health')({
  server: {
    handlers: createApiHandlers({
      GET: () => Response.json({ ok: true }),
      HEAD: () => new Response(null, { status: 200 }),
    }),
  },
})
