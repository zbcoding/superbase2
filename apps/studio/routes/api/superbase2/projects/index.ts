import { createFileRoute } from '@tanstack/react-router'

import { parseJsonBody } from '@/lib/api/apiHelpers'
import type { ApiHandlerContext } from '@/lib/api/apiWrapper'
import {
  checkPostgresConnection,
  createProjectDatabase,
  isValidProjectName,
} from '@/lib/superbase2/db'
import {
  addProjectIfNotExists,
  generateProjectSecrets,
  isSuperBase2Enabled,
  listProjects,
  removeProject,
} from '@/lib/superbase2/projects'
import {
  clampPagination,
  toCreationResponse,
  toProjectDetail,
  toProjectsListResponse,
} from '@/lib/superbase2/response-helpers'
import { createSb2Handlers } from '@/lib/superbase2/route'

function sb2DisabledResponse() {
  return Response.json({ error: { message: 'SuperBase² is not enabled' } }, { status: 404 })
}

function handleGet({ request }: ApiHandlerContext) {
  if (!isSuperBase2Enabled()) return sb2DisabledResponse()

  const projects = listProjects()

  // Version 2 header = paginated response (used by command palette / project switcher).
  if (request.headers.get('version') === '2') {
    const { searchParams } = new URL(request.url)
    const { limit, offset } = clampPagination(searchParams)
    const sort = searchParams.get('sort') || 'name_asc'
    const search = searchParams.get('search') ?? undefined

    return Response.json(toProjectsListResponse(projects, { limit, offset, sort, search }))
  }

  // Version 1 (legacy) = flat array
  return Response.json(projects.map(toProjectDetail))
}

async function handleCreate({ request }: ApiHandlerContext) {
  if (!isSuperBase2Enabled()) return sb2DisabledResponse()

  const { name } = await parseJsonBody<{ name?: unknown }>(request)

  try {
    if (!name || typeof name !== 'string') {
      return Response.json({ error: { message: 'Project name is required' } }, { status: 400 })
    }

    if (!isValidProjectName(name)) {
      return Response.json(
        {
          error: {
            message:
              'Invalid project name. Only lowercase letters and numbers are allowed (2-48 chars). No underscores or hyphens.',
          },
        },
        { status: 400 }
      )
    }

    // Fail fast if Postgres is unreachable — better than a confusing pool timeout
    try {
      await checkPostgresConnection()
    } catch (connErr) {
      console.error('[SuperBase²] Postgres connectivity check failed:', connErr)
      return Response.json(
        { error: { message: 'Cannot reach the database. Is Postgres running?' } },
        { status: 503 }
      )
    }

    // Generate secrets and project ref
    const project = generateProjectSecrets(name)

    // Atomic check-and-add under lock to prevent duplicates.
    // Must happen BEFORE creating the DB to avoid orphaned databases.
    const added = await addProjectIfNotExists(project)
    if (!added) {
      return Response.json(
        { error: { message: `Project '${name}' already exists` } },
        { status: 409 }
      )
    }

    // Create database with schemas
    try {
      await createProjectDatabase(
        project.db,
        project.jwt_secret,
        project.db_password,
        process.env.JWT_EXPIRY || '3600'
      )
    } catch (dbErr) {
      // Roll back the manifest entry if DB creation fails
      try {
        await removeProject(project.ref)
      } catch {
        /* don't mask the original error */
      }
      throw dbErr
    }

    // Return full details including secrets — this is the only time they're shown.
    // The UI's "Start" button drives container boot via the sb2-agent, so we
    // no longer return SSH next_steps here.
    return Response.json(toCreationResponse(project), { status: 201 })
  } catch (err: unknown) {
    console.error('Failed to create project:', err)
    return Response.json({ error: { message: 'Failed to create project' } }, { status: 500 })
  }
}

export const Route = createFileRoute('/api/superbase2/projects/')({
  server: {
    handlers: createSb2Handlers({ GET: handleGet, POST: handleCreate }, { guard: 'sb2' }),
  },
})
