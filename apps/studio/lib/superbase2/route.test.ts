import { afterEach, describe, expect, it, vi } from 'vitest'

import { createSb2Handlers } from './route'

// Upstream routes that sb2 makes project-aware (the pg-meta query route) must
// reject unknown projects in sb2 mode, but keep working unchanged when sb2 is
// disabled: plain self-hosted Studio uses them for the SQL editor and most
// database pages.

vi.mock('./projects', () => ({
  isSuperBase2Enabled: () => process.env.SUPERBASE2_ENABLED !== 'false',
  isValidProjectRef: (ref: string) => /^[a-f0-9]{20}$/.test(ref),
  getProject: (ref: string) => (ref === 'aaaaaaaaaaaaaaaaaaaa' ? { ref } : undefined),
}))

const handler = vi.fn(async () => Response.json({ ok: true }))
const { POST } = createSb2Handlers({ POST: handler }, { guard: 'upstreamProject' })

function call(ref: string) {
  const request = new Request(`http://localhost/api/platform/pg-meta/${ref}/query`, {
    method: 'POST',
    // Same-origin per SUPABASE_PUBLIC_URL, so CSRF passes
    headers: { origin: 'http://studio.test', 'content-type': 'application/json' },
    body: '{}',
  })
  // The handler context also carries router internals this guard never reads
  const context = { request, params: { ref } } as unknown as Parameters<typeof POST>[0]
  return POST(context)
}

describe("guard: 'upstreamProject'", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    handler.mockClear()
  })

  it('rejects unknown projects when SuperBase² is enabled', async () => {
    vi.stubEnv('SUPABASE_PUBLIC_URL', 'http://studio.test')
    const response = await call('bbbbbbbbbbbbbbbbbbbb')
    expect(response.status).toBe(404)
    expect(handler).not.toHaveBeenCalled()
  })

  it('serves known projects when SuperBase² is enabled', async () => {
    vi.stubEnv('SUPABASE_PUBLIC_URL', 'http://studio.test')
    expect((await call('aaaaaaaaaaaaaaaaaaaa')).status).toBe(200)
  })

  it('behaves like upstream (no project check) when SuperBase² is disabled', async () => {
    vi.stubEnv('SUPERBASE2_ENABLED', 'false')
    expect((await call('default')).status).toBe(200)
    expect(handler).toHaveBeenCalledTimes(1)
  })
})
