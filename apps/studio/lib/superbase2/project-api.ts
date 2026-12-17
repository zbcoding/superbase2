import type { MultiProject } from './projects'

/** Base URL of a project's APIs through the main Kong's per-project routes. */
export function getProjectApiUrl(project: MultiProject): string {
  const kongUrl = process.env.SUPABASE_URL || 'http://kong:8000'
  return `${kongUrl}/project/${project.ref}`
}

/**
 * Relays a JSON upstream response the way the stock self-hosted handlers do:
 * the body on success, otherwise the upstream error body (or a generic one)
 * with the upstream status.
 */
export async function relayJsonResponse(response: globalThis.Response): Promise<Response> {
  if (response.ok) return Response.json(await response.json())

  const errorBody = await response.json().catch(() => null)
  return Response.json(
    errorBody && typeof errorBody === 'object'
      ? errorBody
      : { error: { message: response.statusText || 'Internal Server Error' } },
    { status: response.status || 500 }
  )
}
