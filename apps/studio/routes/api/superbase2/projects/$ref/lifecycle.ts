import { createFileRoute } from '@tanstack/react-router'

import { parseJsonBody } from '@/lib/api/apiHelpers'
import {
  AgentUnavailableError,
  callAgent,
  isAgentConfigured,
  type LifecycleAction,
} from '@/lib/superbase2/agent-client'
import { getProject } from '@/lib/superbase2/projects'
import { createSb2Handlers } from '@/lib/superbase2/route'

const ALLOWED_ACTIONS: LifecycleAction[] = ['up', 'down', 'restart']

/**
 * Start / stop / restart a project's container stack via the sb2-agent.
 *
 * The agent runs `superbase2.sh <action> <name>` on the host. Studio has no
 * Docker socket, so this route is the only way to drive lifecycle from the UI
 * (the old path required SSHing to the server).
 */
export const Route = createFileRoute('/api/superbase2/projects/$ref/lifecycle')({
  server: {
    handlers: createSb2Handlers(
      {
        POST: async ({ request, params }) => {
          const project = getProject(params.ref)
          if (!project) {
            return Response.json({ error: { message: 'Project not found' } }, { status: 404 })
          }

          const { action } = await parseJsonBody<{ action?: LifecycleAction }>(request)
          if (!action || !ALLOWED_ACTIONS.includes(action)) {
            return Response.json(
              {
                error: { message: `Invalid action. Must be one of: ${ALLOWED_ACTIONS.join(', ')}` },
              },
              { status: 400 }
            )
          }

          if (!isAgentConfigured()) {
            return Response.json(
              {
                error: {
                  message:
                    'sb2-agent is not configured on this server. Set SB2_AGENT_URL and ' +
                    'SB2_AGENT_TOKEN and redeploy Studio to enable lifecycle controls.',
                },
              },
              { status: 503 }
            )
          }

          try {
            const result = await callAgent(action, project.name)
            return Response.json({ action, ...result }, { status: result.ok === true ? 200 : 500 })
          } catch (err) {
            if (err instanceof AgentUnavailableError) {
              return Response.json({ error: { message: err.message } }, { status: 503 })
            }
            console.error('[SuperBase²] agent call failed:', err)
            return Response.json(
              { error: { message: 'Failed to reach SB2 agent' } },
              { status: 500 }
            )
          }
        },
      },
      { guard: 'project' }
    ),
  },
})
