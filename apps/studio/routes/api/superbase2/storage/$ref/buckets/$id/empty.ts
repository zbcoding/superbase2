import { createFileRoute } from '@tanstack/react-router'

import { storageErrorResponse } from '@/lib/api/self-hosted/storage'
import { createSb2Handlers } from '@/lib/superbase2/route'
import { getStorageClient } from '@/lib/superbase2/storage-client'

export const Route = createFileRoute('/api/superbase2/storage/$ref/buckets/$id/empty')({
  server: {
    handlers: createSb2Handlers(
      {
        POST: async ({ params }) => {
          const supabase = getStorageClient(params.ref)
          const { data, error } = await supabase.storage.emptyBucket(params.id)
          if (error) return storageErrorResponse(error)

          return Response.json(data)
        },
      },
      { guard: 'project' }
    ),
  },
})
