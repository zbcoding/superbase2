import { createFileRoute } from '@tanstack/react-router'

import { parseJsonBody } from '@/lib/api/apiHelpers'
import type { ApiHandlerContext } from '@/lib/api/apiWrapper'
import {
  AgentTimeoutError,
  AgentUnavailableError,
  callAgent,
  isAgentConfigured,
} from '@/lib/superbase2/agent-client'
import { dropProjectDatabase } from '@/lib/superbase2/db'
import { getProject, removeProject } from '@/lib/superbase2/projects'
import { toProjectDetail } from '@/lib/superbase2/response-helpers'
import { createSb2Handlers } from '@/lib/superbase2/route'

// The 'project' guard answers an invalid or unknown ref with 404 (not 400) so
// Studio's RouteValidationWrapper silently redirects to DEFAULT_HOME instead of
// toasting "You do not have access to this project". Catches legacy
// /project/default bookmarks from pre-SB2 self-hosted installs.
function projectNotFound() {
  return Response.json({ error: { message: 'Project not found' } }, { status: 404 })
}

function handleGet({ params }: ApiHandlerContext) {
  const project = getProject(params.ref)
  if (!project) return projectNotFound()

  return Response.json(toProjectDetail(project))
}

async function handlePatch({ request, params }: ApiHandlerContext) {
  const project = getProject(params.ref)
  if (!project) return projectNotFound()

  const { name } = await parseJsonBody<{ name?: unknown }>(request)

  // Renaming is not supported in SuperBase² because per-project containers
  // (auth-<name>, rest-<name>, meta-<name>, etc.) are addressed by name on the
  // Docker network. A manifest rename without restarting containers would break
  // the pg-meta proxy and Kong routing immediately. The database name
  // (project_<name>) also can't be changed while clients are connected.
  if (name && typeof name === 'string' && name !== project.name) {
    return Response.json(
      {
        error: {
          message:
            'Project renaming is not supported in SuperBase². Per-project containers ' +
            'are addressed by name on the Docker network. To rename, destroy and recreate the project.',
        },
      },
      { status: 400 }
    )
  }

  // No rename requested — return current state
  return Response.json(toProjectDetail(project))
}

async function handleDelete({ params }: ApiHandlerContext) {
  const ref = params.ref
  const project = getProject(ref)
  if (!project) return projectNotFound()

  const warnings: string[] = []

  // Best-effort: have the agent destroy the project's stack before dropping the
  // DB — containers (so auto-restarting services can't reconnect mid-drop),
  // storage/functions volumes, the on-disk .env/compose files and its Kong
  // routes. Removing only the manifest entry would leave the disk state behind,
  // and the next manifest sync would bring the deleted project back. If the
  // agent is unavailable, fall through with a warning — the caller already
  // confirmed deletion intent, so we shouldn't block on agent health.
  if (isAgentConfigured()) {
    try {
      const result = await callAgent('destroy', project.name)
      if (!result.ok) {
        const detail = (result.stderr || result.stdout || '').trim().slice(0, 300)
        warnings.push(
          `sb2-agent reported 'destroy' failed (exit ${result.exit_code})${detail ? `: ${detail}` : ''}. Containers may still be running; the DB drop below may fail if they reconnect.`
        )
      }
    } catch (err) {
      // The agent is still running the destroy (or waiting for another
      // command to release the state lock). Dropping the DB now would race the
      // project's still-running containers, so leave it to the agent; a retry
      // after it finishes removes the manifest entry.
      if (err instanceof AgentTimeoutError) {
        return Response.json(
          {
            error: {
              message: `Deleting '${project.name}' is taking longer than expected and is still running on the server. Try deleting the project again in a few minutes to finish.`,
            },
          },
          { status: 504 }
        )
      }
      warnings.push(
        `Could not destroy the project stack via sb2-agent (${
          err instanceof AgentUnavailableError ? err.message : 'unknown error'
        }). SSH in and run ./superbase2.sh destroy ${project.name} to remove its containers, volumes and files.`
      )
    }
  } else {
    warnings.push(
      `sb2-agent not configured — the project's containers, volumes and files were not removed. SSH in and run ./superbase2.sh destroy ${project.name}.`
    )
  }

  try {
    await dropProjectDatabase(project.db)
  } catch (err: unknown) {
    console.error('Failed to drop database:', err)
    return Response.json(
      {
        error: {
          message:
            'Failed to drop database. Per-project containers may still be running and reconnecting. Stop them first, then retry.',
        },
      },
      { status: 500 }
    )
  }

  try {
    await removeProject(ref)
  } catch (err: unknown) {
    console.error('Database dropped but failed to remove manifest entry:', err)
    warnings.push(
      'Database dropped but failed to remove manifest entry. The project may still appear in the UI until the manifest is manually cleaned up.'
    )
  }

  return Response.json({ message: 'Project deleted', warnings })
}

export const Route = createFileRoute('/api/superbase2/projects/$ref/')({
  server: {
    handlers: createSb2Handlers(
      { GET: handleGet, PATCH: handlePatch, DELETE: handleDelete },
      { guard: 'project' }
    ),
  },
})
