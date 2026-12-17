/**
 * Log drains are not available in SuperBase²: per-project service logs never
 * reach Logflare (vector only routes the main stack's containers), and the
 * shared `db` logs mix every project. Forwarding them would ship the wrong
 * project's data, so list calls return nothing and mutations fail loudly
 * instead of pretending to succeed.
 *
 * `subPath` is the part after `log-drains` / `audit-log-drains`: '' for the
 * list, `/<token>` or `/<token>/test` for a single drain.
 */
export function logDrainsUnavailable(request: Request, subPath: string): Response {
  if (request.method === 'GET') {
    return subPath === ''
      ? Response.json([])
      : Response.json({ error: { message: 'Log drain not found' } }, { status: 404 })
  }
  return Response.json(
    { error: { message: 'Log drains are not available in SuperBase² projects' } },
    { status: 400 }
  )
}
