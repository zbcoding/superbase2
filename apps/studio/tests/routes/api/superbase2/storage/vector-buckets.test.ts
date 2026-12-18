import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'

import { getStorageClient } from '@/lib/superbase2/storage-client'
import { Route } from '@/routes/api/superbase2/storage/$ref/vector-buckets/index'

vi.mock('@/lib/superbase2/auth', () => ({
  guardSb2Project: () => ({}),
  guardSb2: () => ({}),
  requireAuth: () => ({}),
}))
vi.mock('@/lib/superbase2/storage-client', () => ({ getStorageClient: vi.fn() }))

const REF = 'abcdefabcdefabcdefab'

describe('sb2 /api/superbase2/storage/$ref/vector-buckets', () => {
  // Each project has its own storage; the main-stack admin client would list the wrong buckets.
  it("lists the project's own vector buckets", async () => {
    const buckets = { vectorBuckets: [{ vectorBucketName: 'embeddings' }] }
    vi.mocked(getStorageClient).mockReturnValue({
      storage: { vectors: { listBuckets: async () => ({ data: buckets, error: null }) } },
    } as unknown as SupabaseClient)

    const handlers = Route.options.server?.handlers as {
      GET: (ctx: { request: Request; params: { ref: string } }) => Promise<Response>
    }
    const response = await handlers.GET({
      request: new Request(`http://localhost/api/superbase2/storage/${REF}/vector-buckets`),
      params: { ref: REF },
    })

    expect(getStorageClient).toHaveBeenCalledWith(REF)
    expect(await response.json()).toEqual(buckets)
  })
})
