import { afterEach, describe, expect, it, vi } from 'vitest'

import { handleSb2Request } from './rewrites'

// TanStack Router matches routes case-insensitively on the decoded path, so the
// sb2 layer must match the same way. Otherwise a request like
// `/api/Platform/projects/x/api-keys/temporary` skips every sb2 guard and
// reaches upstream's handler, which hands out the main stack's service key.
function run(path: string, options: { basePath?: string; method?: string } = {}) {
  const next = vi.fn(async (request: Request) => Response.json({ reached: request.url }))
  const request = new Request(`http://localhost${path}`, { method: options.method ?? 'GET' })
  const result = handleSb2Request(request, options.basePath ?? '', next)
  return { next, result }
}

async function rewrittenPath(path: string, basePath?: string) {
  const { next, result } = run(path, { basePath })
  const response = await result
  expect(response.status).toBe(200)
  expect(next).toHaveBeenCalledTimes(1)
  return new URL(next.mock.calls[0][0].url).pathname
}

describe('handleSb2Request', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('rewrites platform API paths as before', async () => {
    expect(await rewrittenPath('/api/platform/profile')).toBe('/api/superbase2/profile')
    expect(await rewrittenPath('/api/platform/storage/abc/buckets')).toBe(
      '/api/superbase2/storage/abc/buckets'
    )
  })

  it('rewrites case variants the router would also match', async () => {
    expect(await rewrittenPath('/api/Platform/projects/abc/api-keys/temporary')).toBe(
      '/api/superbase2/projects/abc/api-keys/temporary'
    )
    expect(await rewrittenPath('/API/PLATFORM/storage/abc/buckets')).toBe(
      '/api/superbase2/storage/abc/buckets'
    )
    expect(await rewrittenPath('/api/platform/PROJECTS/abc/settings')).toBe(
      '/api/superbase2/projects/abc/settings'
    )
  })

  it('keeps basePath and case in both halves of the request', async () => {
    expect(await rewrittenPath('/base/api/Platform/profile', '/base')).toBe(
      '/base/api/superbase2/profile'
    )
  })

  it('keeps encoded route parameters encoded', async () => {
    expect(await rewrittenPath('/api/platform/storage/abc/buckets/a%2Fb/objects')).toBe(
      '/api/superbase2/storage/abc/buckets/a%2Fb/objects'
    )
  })

  it('refuses platform paths that only match after percent-decoding', async () => {
    const { next, result } = run('/api/%70latform/projects/abc/settings')
    expect((await result).status).toBe(400)
    expect(next).not.toHaveBeenCalled()
  })

  it('sends snippet requests to the project snippets path, not upstream content routes', async () => {
    const { next, result } = run('/api/Platform/projects/not-a-ref/content')
    expect((await result).status).toBe(404)
    expect(next).not.toHaveBeenCalled()
  })

  it('leaves non-platform paths alone', async () => {
    const { next, result } = run('/sb2')
    await result
    expect(new URL(next.mock.calls[0][0].url).pathname).toBe('/sb2')
  })

  it('is a no-op when SuperBase² is disabled', async () => {
    vi.stubEnv('SUPERBASE2_ENABLED', 'false')
    expect(await rewrittenPath('/api/Platform/profile')).toBe('/api/Platform/profile')
  })
})
